import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { curriculum } from '../testFixtures';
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
});
