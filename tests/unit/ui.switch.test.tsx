import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from '@/components/ui';

describe('Switch', () => {
  it('is a named switch that reports and toggles its state', () => {
    const onCheckedChange = vi.fn();
    const { rerender } = render(<Switch checked={false} onCheckedChange={onCheckedChange}>Required</Switch>);
    const toggle = screen.getByRole('switch', { name: 'Required' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true);

    rerender(<Switch checked onCheckedChange={onCheckedChange}>Required</Switch>);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('switch'));
    expect(onCheckedChange).toHaveBeenLastCalledWith(false);
  });

  it('uses the action track when on and the ink track when off, with a 44px hit target', () => {
    const { rerender } = render(<Switch checked onCheckedChange={vi.fn()}>Required</Switch>);
    const track = () => screen.getByRole('switch').querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(screen.getByRole('switch').className).toMatch(/min-h-11/);
    expect(track().className).toMatch(/bg-action/);
    rerender(<Switch checked={false} onCheckedChange={vi.fn()}>Required</Switch>);
    expect(track().className).toMatch(/bg-ink-300/);
  });

  it('does not toggle when disabled', () => {
    const onCheckedChange = vi.fn();
    render(<Switch checked={false} disabled onCheckedChange={onCheckedChange}>Required</Switch>);
    fireEvent.click(screen.getByRole('switch'));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
