import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CourseSyllabus } from '../../syllabi/api/syllabi';
import { SyllabusSections } from '../../syllabi/components/SyllabusSections';
import { courseSyllabus, syllabus } from '../../syllabi/testFixtures';
import { CourseSyllabusInlineSection } from './CourseSyllabusInlineSection';

const query = vi.hoisted(() => ({
  data: undefined as CourseSyllabus | undefined,
  isPending: false,
  isError: false,
  error: null as Error | null,
  refetch: vi.fn(),
}));
vi.mock('../../syllabi/hooks/useSyllabus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../syllabi/hooks/useSyllabus')>()),
  useCourseSyllabus: () => query,
}));
vi.mock('../../syllabi/components/SyllabusActions', () => ({
  SyllabusActions: () => null,
}));
vi.mock('../../syllabi/components/SyllabusCloPloMatrixSection', () => ({
  SyllabusCloPloMatrixSection: () => null,
}));

function renderSection(
  element = <CourseSyllabusInlineSection courseId="c1" />,
) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <App>{element}</App>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  query.data = undefined;
  query.isError = false;
  query.error = null;
  query.refetch.mockClear();
});

it('shows an inline error with a retry action', () => {
  query.isError = true;
  query.error = new Error('Failed to fetch');
  renderSection();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Không tải được đề cương chi tiết học phần.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(query.refetch).toHaveBeenCalledOnce();
});

it('collapses the duplicate overview when embedded, while keeping it available', async () => {
  query.data = courseSyllabus({
    draft: syllabus({ englishDescription: '<p>Existing description</p>' }),
  });
  renderSection();
  expect(screen.getByText('Mô tả tiếng Việt')).toBeInTheDocument();
  expect(screen.queryByText('Existing description')).not.toBeInTheDocument();
  expect(screen.queryByText('English')).not.toBeInTheDocument();
  expect(screen.queryByText('Tiếng Việt')).not.toBeInTheDocument();
  expect(screen.queryByText('Chưa dịch')).not.toBeInTheDocument();
  expect(screen.queryByText('1. Mã học phần')).not.toBeInTheDocument();
  const overview = screen.getByRole('button', {
    name: /Thông tin chung học phần/,
  });
  expect(overview).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(overview);
  await waitFor(() => expect(screen.getByText('1. Mã học phần')).toBeVisible());
});

it.each(['DRAFT', 'HISTORICAL'] as const)(
  'keeps the overview expanded by default for %s previews',
  (status) => {
    renderSection(
      <SyllabusSections
        syllabus={syllabus({ status })}
        course={courseSyllabus().course}
      />,
    );
    expect(screen.getByText('1. Mã học phần')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Thông tin chung học phần/ }),
    ).not.toBeInTheDocument();
  },
);
