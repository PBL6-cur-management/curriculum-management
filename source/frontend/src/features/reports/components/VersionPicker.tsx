import { Flex, Select } from 'antd';
import { useState } from 'react';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import {
  VERSION_STATUS_LABELS,
  versionLabel,
} from '../../../shared/constants/versionLabels';
import { useProgram, useProgramList } from '../../programs/hooks/usePrograms';
import type { ProgramSummary } from '../../programs/api/programs';

interface ReportProgramSelectProps {
  label: string;
  programId: string;
  onChange: (program: ProgramSummary) => void;
}

export function ReportProgramSelect({
  label,
  programId,
  onChange,
}: ReportProgramSelectProps) {
  const [term, setTerm] = useState('');
  const search = useDebouncedValue(term.trim(), 300);
  const programs = useProgramList({
    page: 1,
    pageSize: 100,
    q: search || undefined,
  });
  const items = programs.data?.items ?? [];
  return (
    <Select
      aria-label={label}
      showSearch={{ onSearch: setTerm, filterOption: false }}
      popupMatchSelectWidth={false}
      placeholder="Chọn chương trình"
      style={{ width: 340, maxWidth: '100%' }}
      loading={programs.isFetching}
      value={programId || undefined}
      onChange={(next: string) => {
        const chosen = items.find((item) => item.id === next);
        if (chosen) onChange(chosen);
      }}
      options={items.map((item) => ({
        value: item.id,
        label: `${item.programCode} — ${item.programName}`,
      }))}
    />
  );
}

interface VersionPickerProps {
  label: string;
  programId: string;
  versionId: string;
  onChange: (value: { programId: string; versionId: string }) => void;
}

// Program first, then one of its versions; the program's current version is picked by default.
export function VersionPicker({
  label,
  programId,
  versionId,
  onChange,
}: VersionPickerProps) {
  const program = useProgram(programId);
  const versions = program.data?.versions ?? [];
  return (
    <Flex gap={10} wrap align="center" style={{ flex: '1 1 auto' }}>
      <ReportProgramSelect
        label={`${label}: chương trình`}
        programId={programId}
        onChange={(chosen) =>
          onChange({
            programId: chosen.id,
            versionId: chosen.currentVersion?.id ?? '',
          })
        }
      />
      <Select
        aria-label={`${label}: phiên bản`}
        popupMatchSelectWidth={false}
        placeholder="Phiên bản"
        style={{ width: 240, maxWidth: '100%' }}
        disabled={!programId}
        loading={program.isFetching}
        value={versionId || undefined}
        onChange={(next: string) => onChange({ programId, versionId: next })}
        options={versions.map((version) => ({
          value: version.id,
          label: `${versionLabel(version)}${'decisionNumber' in version && version.decisionNumber ? ` (${String(version.decisionNumber)})` : ''} · ${VERSION_STATUS_LABELS[version.status]}`,
        }))}
      />
    </Flex>
  );
}
