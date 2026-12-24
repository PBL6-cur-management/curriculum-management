import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { PdfExportButton } from './PdfExportButton';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderExport() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <PdfExportButton programId="p1" versionId="v1" />
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xuất PDF' }));
}

it('resets on a failed status request', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'pdf' }))
    .mockResolvedValueOnce(
      Response.json(
        { message: 'Không đọc được trạng thái PDF.' },
        { status: 503 },
      ),
    );
  vi.stubGlobal('fetch', fetch);
  renderExport();
  expect(
    await screen.findByText('Không đọc được trạng thái PDF.'),
  ).toBeVisible();
  expect(await screen.findByRole('button', { name: 'Xuất PDF' })).toBeEnabled();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('stops waiting after two minutes even when a poll never resolves', async () => {
  vi.useFakeTimers();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'pdf' }))
    .mockReturnValueOnce(new Promise(() => {}));
  vi.stubGlobal('fetch', fetch);
  renderExport();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120_001);
  });
  expect(screen.getByRole('button', { name: 'Xuất PDF' })).toBeEnabled();
  expect(screen.getByText(/Đã chờ tạo PDF quá 2 phút/)).toBeVisible();
});
