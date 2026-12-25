import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { curriculum, item, trackFixture } from '../testFixtures';
import { CurriculumTable } from './CurriculumTable';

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
});
