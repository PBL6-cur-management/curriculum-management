import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COHORT, SEMESTER, cohortSchedule, json, renderReleasePage } from '../testRender';
import { CohortVersionStatusModal } from './CohortVersionStatusModal';

afterEach(() => vi.unstubAllGlobals());

const DISABLED_ASSIGNMENT = {
  id: 'a1',
  disabledAt: '2026-10-01T00:00:00.000Z',
  supersededByVersion: { id: 'v2', versionNumber: '1.1' },
  cohort: COHORT,
  version: { versionNumber: '1.0' },
  fromSemester: SEMESTER,
};

describe('CohortVersionStatusModal', () => {
  it('resets 409 error when toggling useLatestCorrection so the user can retry restoring the original version (P1-5)', async () => {
    let attempts = 0;
    const onClose = vi.fn();
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <ConfigProvider theme={{ token: { motion: false } }}>
          <CohortVersionStatusModal
            programId="p1"
            assignment={DISABLED_ASSIGNMENT}
            schedule={[DISABLED_ASSIGNMENT]}
            expectedRevision="rev-1"
            stale={false}
            onClose={onClose}
          />
        </ConfigProvider>
      ),
      writeResponse: () => {
        attempts += 1;
        if (attempts === 1) {
          return json(
            {
              code: 'CORRECTION_CONFLICT',
              message: 'Bản đính chính mới nhất đang trùng kỳ.',
            },
            409,
          );
        }
        return json(cohortSchedule({ revision: 'rev-2' }));
      },
    });

    const confirmButton = screen.getByRole('button', {
      name: 'Xác nhận khôi phục',
    });
    expect(confirmButton).toBeEnabled();
    fireEvent.click(confirmButton);

    expect(
      await screen.findByText('Bản đính chính mới nhất đang trùng kỳ.'),
    ).toBeInTheDocument();
    expect(confirmButton).toBeDisabled();

    // Unchecking useLatestCorrection resets the non-stale 409 error and unlocks confirmation.
    const checkbox = screen.getByRole('checkbox', {
      name: /Tự động chuyển sang áp dụng bản đính chính mới nhất/,
    });
    fireEvent.click(checkbox);
    await waitFor(() => expect(confirmButton).toBeEnabled());

    fireEvent.click(confirmButton);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(writes).toHaveLength(2);
    expect(writes[0].body).toMatchObject({ useLatestCorrection: true });
    expect(writes[1].body).toMatchObject({ useLatestCorrection: false });
  });

  it('keeps reload requirement when 409 is caused by STALE_REVISION even after toggling useLatestCorrection (P1-5)', async () => {
    renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <ConfigProvider theme={{ token: { motion: false } }}>
          <CohortVersionStatusModal
            programId="p1"
            assignment={DISABLED_ASSIGNMENT}
            schedule={[DISABLED_ASSIGNMENT]}
            expectedRevision="rev-1"
            stale={false}
            onClose={vi.fn()}
          />
        </ConfigProvider>
      ),
      writeResponse: () =>
        json(
          {
            code: 'STALE_REVISION',
            message: 'Lịch gán khóa vừa thay đổi.',
          },
          409,
        ),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận khôi phục' }));
    expect(
      await screen.findByRole('button', { name: 'Nạp lại dữ liệu' }),
    ).toBeEnabled();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Tự động chuyển sang áp dụng bản đính chính mới nhất/,
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Nạp lại dữ liệu' }),
    ).toBeEnabled();
  });
});
