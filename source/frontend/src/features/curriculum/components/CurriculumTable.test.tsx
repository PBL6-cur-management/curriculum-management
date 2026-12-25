import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { curriculum, item, trackFixture } from '../testFixtures';
import { curriculumSyllabusTo } from '../utils/syllabusLink';
import { CurriculumTable } from './CurriculumTable';
import { SemesterBoard } from './SemesterBoard';

describe('curriculum table', () => {
  it('links course codes to course detail', () => {
    const data = curriculum();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CurriculumTable
            curriculum={data}
            items={data.items}
            sortable={false}
            onEdit={() => {}}
            onRequisites={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('link', { name: 'MAT101' })).toHaveAttribute(
      'href',
      '/courses/c-MAT101',
    );
  });

  it('applies wrapping styles to requisite and track tags to prevent cell bleed', () => {
    const data = curriculum({
      items: [
        item('IT301', 'Mạng máy tính', {
          plannedSemester: 3,
          isElective: true,
          electiveGroup: { id: 'g1', groupCode: 'TC-LONG-GROUP-CODE' },
          track: trackFixture({ trackCode: 'CNPM-LONG-TRACK' }),
          requisites: [
            {
              id: 'r1',
              relationType: 'COREQUISITE',
              minScore: null,
              sourceSemester: 3,
              sourceCourse: {
                id: 'c-1025060',
                courseCode: '1025060',
                courseName: 'Đồ án cơ sở',
                credits: '2',
                status: 'ACTIVE',
              },
            },
          ],
        }),
      ],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CurriculumTable
            curriculum={data}
            items={data.items}
            sortable={false}
            onEdit={() => {}}
            onRequisites={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const reqTag = screen.getByText(/Song hành: 1025060/).closest('.ant-tag');
    expect(reqTag).toHaveStyle({
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      maxWidth: '100%',
    });
    const trackTag = screen.getByText('CNPM-LONG-TRACK').closest('.ant-tag');
    expect(trackTag).toHaveStyle({
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      maxWidth: '100%',
    });
  });

  it('pins versionId on syllabus links for ACTIVE and PENDING versions, but omits it for DRAFT (P1-7)', async () => {
    expect(
      curriculumSyllabusTo('c1', { id: 'v-draft', status: 'DRAFT' }),
    ).toBe('/courses/c1/syllabus');
    expect(
      curriculumSyllabusTo('c1', { id: 'v-active', status: 'ACTIVE' }),
    ).toBe('/courses/c1/syllabus?versionId=v-active');
    expect(
      curriculumSyllabusTo('c1', { id: 'v-pending', status: 'PENDING' }),
    ).toBe('/courses/c1/syllabus?versionId=v-pending');

    const activeData = curriculum({
      version: { ...curriculum().version, id: 'v-active', status: 'ACTIVE' },
    });
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CurriculumTable
            curriculum={activeData}
            items={activeData.items}
            sortable={false}
            onEdit={() => {}}
            onRequisites={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Thao tác/ })[0]);
    expect(await screen.findByRole('link', { name: 'Đề cương' })).toHaveAttribute(
      'href',
      '/courses/c-MAT101/syllabus?versionId=v-active',
    );
    unmount();

    const pendingData = curriculum({
      version: { ...curriculum().version, id: 'v-pending', status: 'PENDING' },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SemesterBoard
            curriculum={pendingData}
            items={pendingData.items}
            onEdit={() => {}}
            onRequisites={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Thao tác/ })[0]);
    expect(await screen.findByRole('link', { name: 'Đề cương' })).toHaveAttribute(
      'href',
      '/courses/c-MAT101/syllabus?versionId=v-pending',
    );
  });

  it('uses compact padding class on TT column and overflowWrap anywhere on course name (P2-2)', () => {
    const data = curriculum();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CurriculumTable
            curriculum={data}
            items={data.items}
            sortable={false}
            onEdit={() => {}}
            onRequisites={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('columnheader', { name: 'TT' })).toHaveClass(
      'ctdt-compact-num-col',
    );
    expect(screen.getByText('Giải tích 1')).toHaveStyle({
      overflowWrap: 'anywhere',
    });
  });
});
