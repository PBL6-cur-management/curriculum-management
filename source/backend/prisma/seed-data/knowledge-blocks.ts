import type { PrismaClient } from '../../src/generated/prisma/client.js';

// Official 7 knowledge blocks from Mau DCCT 2026_He thong quan ly CTDT.docx (Section 8).
// Managed dynamically in DB by R1 (Phòng Đào tạo và Bảo đảm chất lượng).
// Default: all blocks require Level-2 (Program Director) approval; R1 can toggle per block or override per course.
export const SEED_KNOWLEDGE_BLOCKS: readonly {
  blockCode: string;
  blockName: string;
  requiredCredits: string | null;
  requiresDirectorApproval: boolean;
  sortOrder: number;
}[] = [
  {
    blockCode: 'GDDC',
    blockName: 'Giáo dục đại cương',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 1,
  },
  {
    blockCode: 'TOAN_KHCB',
    blockName: 'Toán và KH cơ bản',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 2,
  },
  {
    blockCode: 'BO_TRO',
    blockName: 'Kiến thức bổ trợ',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 3,
  },
  {
    blockCode: 'CSN',
    blockName: 'Kiến thức Cơ sở ngành',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 4,
  },
  {
    blockCode: 'CN',
    blockName: 'Kiến thức Chuyên ngành',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 5,
  },
  {
    blockCode: 'CNCS',
    blockName: 'Kiến thức Chuyên ngành chuyên sâu',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 6,
  },
  {
    blockCode: 'DA_TT_TN',
    blockName: 'Dự án/Đồ án/Thực tập/Tốt nghiệp',
    requiredCredits: null,
    requiresDirectorApproval: true,
    sortOrder: 7,
  },
];

export async function seedKnowledgeBlocks(prisma: PrismaClient): Promise<void> {
  for (const block of SEED_KNOWLEDGE_BLOCKS) {
    await prisma.knowledgeBlock.upsert({
      where: { blockCode: block.blockCode },
      update: {
        blockName: block.blockName,
        sortOrder: block.sortOrder,
      },
      create: block,
    });
  }
}
