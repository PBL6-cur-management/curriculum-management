import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { coursePloMatrix } from '../testFixtures';
import { json, renderOutcomePage } from '../testRender';
import { CoursePloMatrixPage } from './CoursePloMatrixPage';

const URL = '/api/program-versions/v1/course-plo-matrix';

function renderPage(data = coursePloMatrix()) {
  return renderOutcomePage({
    path: '/programs/:programId/versions/:versionId/course-plo-matrix',
    entry: '/programs/p1/versions/v1/course-plo-matrix',
    element: <CoursePloMatrixPage />,
    reads: { [URL]: data },
    writeResponse: () => json({}),
  });
}

const rowOf = async (code: string) =>
  (await screen.findByText(new RegExp(code))).closest('tr')!;

afterEach(() => vi.unstubAllGlobals());

describe('CoursePloMatrixPage', () => {
  it('shows credits column and checked state for mapped cells', async () => {
    renderPage();
    const row = await rowOf('IT001');
    expect(row).toHaveTextContent('3');
    const checkboxes1 = within(row).getAllByRole('checkbox');
    expect(checkboxes1[0]).toBeChecked();
    expect(checkboxes1[1]).not.toBeChecked();
    const checkboxes2 = within(await rowOf('IT002')).getAllByRole('checkbox');
    expect(checkboxes2[0]).not.toBeChecked();
  });

  it('saves mapping with default weight 1 when checking an unmapped cell', async () => {
    const { writes } = renderPage();
    const row = await rowOf('IT002');
    fireEvent.click(within(row).getAllByRole('checkbox')[0]!);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({
      method: 'PUT',
      url: '/api/curriculum-items/i2/plo-weights/p-PLO1',
      body: { weight: '1' },
    });
  });

  it('asks before unchecking a cell that carries CLO links, then deletes it (NT-B3-04)', async () => {
    const { writes } = renderPage();
    const row = await rowOf('IT001');
    fireEvent.click(within(row).getAllByRole('checkbox')[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(
      'Xóa ô này sẽ xóa 2 liên kết CLO–PLO của học phần với PLO này.',
    );
    expect(writes).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ chọn' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({
      method: 'DELETE',
      url: '/api/curriculum-items/i1/plo-weights/p-PLO1',
    });
  });

  it('is read-only when the caller cannot edit', async () => {
    renderPage(coursePloMatrix({ canEdit: false, editPath: null }));
    const row = await rowOf('IT001');
    expect(
      within(row).getByRole('img', { name: 'check' }),
    ).toBeInTheDocument();
    expect(within(row).queryAllByRole('checkbox')).toHaveLength(0);
  });
});
