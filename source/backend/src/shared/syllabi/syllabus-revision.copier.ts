import { HttpStatus } from '@nestjs/common';
import { AppException } from '../exception/app.exception.js';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Prisma, SyllabusStatus } from '../../generated/prisma/client.js';
import type { FileStorageService } from '../files/file-storage.service.js';
import { sanitizeRichText } from '../rich-text/sanitize-rich-text.js';
import { SYLLABUS_SECTION_FIELDS } from './syllabus-sections.js';

const SYLLABUS_FILES_DIR = 'syllabi';

async function streamToBytes(
  stream: NodeJS.ReadableStream,
): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return new Uint8Array(Buffer.concat(chunks));
}

// Copies a revision's text, weeks, CLOs, week–CLO links, grade formula, assessment–CLO links and attachments into a request's working copy.
// The copy has no revision number: F-15 numbers it when it publishes (Syllabus_number_unless_copy).
// Every rich-text value goes through sanitizeRichText again; a copy is a write like any other.
export async function copySyllabusRevision(
  tx: Prisma.TransactionClient,
  fromId: string,
  copy: { sourceRequestId: string },
  files?: Pick<FileStorageService, 'open' | 'write' | 'remove'>,
): Promise<string> {
  const from = await tx.syllabus.findUniqueOrThrow({
    where: { id: fromId },
    include: {
      weeklyContents: {
        include: { cloLinks: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      },
      clos: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      assessmentComponents: {
        include: { mappings: true },
        orderBy: [{ componentCode: 'asc' }, { id: 'asc' }],
      },
      attachments: {
        orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
      },
    },
  });
  const sections = Object.fromEntries(
    SYLLABUS_SECTION_FIELDS.map((field) => [
      field,
      sanitizeRichText(from[field]),
    ]),
  );
  const created = await tx.syllabus.create({
    data: {
      courseId: from.courseId,
      status: SyllabusStatus.DRAFT,
      revisionNumber: null,
      ...sections,
      timeAllocation:
        from.timeAllocation === null
          ? Prisma.JsonNull
          : (from.timeAllocation as Prisma.InputJsonValue),
      approvalSigners:
        from.approvalSigners === null
          ? Prisma.JsonNull
          : (from.approvalSigners as Prisma.InputJsonValue),
      sourceRequestId: copy.sourceRequestId,
      baseRevisionId: from.id,
      failingScore: from.failingScore,
    },
    select: { id: true },
  });
  const clos = await tx.cLO.createManyAndReturn({
    data: from.clos.map((clo) => ({
      syllabusId: created.id,
      cloCode: clo.cloCode,
      description: clo.description,
      englishDescription: clo.englishDescription,
      cognitiveLevel: clo.cognitiveLevel,
      knowledgeLevel: clo.knowledgeLevel ?? null,
      skillLevel: clo.skillLevel ?? null,
      autonomyLevel: clo.autonomyLevel ?? null,
      piIndicators: clo.piIndicators ?? null,
      sortOrder: clo.sortOrder,
    })),
    select: { id: true, cloCode: true },
  });
  const newCloByOld = new Map<string, string>();
  for (const old of from.clos) {
    const made = clos.find((clo) => clo.cloCode === old.cloCode);
    if (made) newCloByOld.set(old.id, made.id);
  }
  for (const week of from.weeklyContents) {
    const { id } = await tx.weeklyContent.create({
      data: {
        syllabusId: created.id,
        weekLabel: week.weekLabel,
        sortOrder: week.sortOrder,
        content: sanitizeRichText(week.content) ?? week.content,
        teachingActivities: sanitizeRichText(week.teachingActivities),
        assessmentRefs: week.assessmentRefs ?? null,
      },
      select: { id: true },
    });
    const links = week.cloLinks.flatMap((link) => {
      const cloId = newCloByOld.get(link.cloId);
      return cloId ? [{ weeklyContentId: id, cloId }] : [];
    });
    if (links.length > 0) await tx.weeklyContentCLO.createMany({ data: links });
  }
  for (const component of from.assessmentComponents) {
    const { id } = await tx.assessmentComponent.create({
      data: {
        syllabusId: created.id,
        componentCode: component.componentCode,
        componentName: component.componentName,
        assessmentItem: component.assessmentItem ?? null,
        weight: component.weight,
        itemWeight: component.itemWeight ?? null,
        assessmentForm: component.assessmentForm,
        rubricCriteria: component.rubricCriteria ?? null,
        isConditional: component.isConditional,
        conditionThreshold: component.conditionThreshold,
        failingScore: component.failingScore,
      },
      select: { id: true },
    });
    const links = component.mappings.flatMap((link) => {
      const cloId = newCloByOld.get(link.cloId);
      return cloId
        ? [{ assessmentComponentId: id, cloId, cloWeight: link.cloWeight }]
        : [];
    });
    if (links.length > 0) {
      await tx.assessmentCLOMapping.createMany({ data: links });
    }
  }
  const attachments = from.attachments ?? [];
  if (attachments.length > 0) {
    const failure = {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'SYLLABUS_ATTACHMENT_COPY_FAILED',
      message: 'Không thể sao chép tệp đính kèm của đề cương.',
    };
    if (!files) throw new AppException(failure);
    const paths: string[] = [];
    try {
      const copiedRows: Prisma.SyllabusAttachmentCreateManyInput[] = [];
      for (const attachment of attachments) {
        const ext = path.posix.extname(attachment.filePath);
        const nextPath = path.posix.join(
          SYLLABUS_FILES_DIR,
          created.id,
          `${randomUUID()}${ext}`,
        );
        const { stream } = await files.open(attachment.filePath);
        const bytes = await streamToBytes(stream);
        paths.push(nextPath);
        await files.write(nextPath, bytes);
        copiedRows.push({
          syllabusId: created.id,
          materialKind: attachment.materialKind,
          fileName: attachment.fileName,
          fileType: attachment.fileType,
          filePath: nextPath,
          sizeBytes: attachment.sizeBytes,
          uploadedById: attachment.uploadedById,
        });
      }
      await tx.syllabusAttachment.createMany({ data: copiedRows });
    } catch (error) {
      await Promise.allSettled(
        paths.flatMap((file) => [
          files.remove(file),
          files.remove(file + '.part'),
        ]),
      );
      if (error instanceof AppException) throw error;
      throw new AppException(failure);
    }
  }
  return created.id;
}
