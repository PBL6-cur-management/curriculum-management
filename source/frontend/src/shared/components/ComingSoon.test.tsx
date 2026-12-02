import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ComingSoonPage } from './ComingSoon';

it('shows the minimal development status for data integration', () => {
  render(<ComingSoonPage />);
  expect(screen.getByText('Đang phát triển')).toBeInTheDocument();
  expect(
    screen.queryByText(/Tính năng này làm gì|Vì sao chưa bật|SMTP/),
  ).not.toBeInTheDocument();
});
