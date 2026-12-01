import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Progress } from '@/components/ui';

function fillWidth(bar: HTMLElement): string {
  return (bar.firstElementChild as HTMLElement).style.width;
}

describe('Progress', () => {
  it('exposes a determinate progressbar with the current value', () => {
    render(<Progress value={2} max={5} aria-label="Interview progress" />);
    const bar = screen.getByRole('progressbar', { name: 'Interview progress' });
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '5');
    expect(bar).toHaveAttribute('aria-valuenow', '2');
    expect(fillWidth(bar)).toBe('40%');
  });

  it('clamps out-of-range values and a zero max', () => {
    const { rerender } = render(<Progress value={9} max={3} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
    expect(fillWidth(screen.getByRole('progressbar'))).toBe('100%');

    rerender(<Progress value={-1} max={0} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemax', '1');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(fillWidth(bar)).toBe('0%');
  });

  it('uses only design-system tokens', () => {
    render(<Progress value={1} max={2} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.className).toMatch(/bg-ink-300/);
    expect((bar.firstElementChild as HTMLElement).className).toMatch(/bg-action/);
  });
});
