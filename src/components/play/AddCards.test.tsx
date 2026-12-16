// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import AddCards from './AddCards';

it('asks on the page before a very large import, as a browser confirm box would end full screen', async () => {
  const confirm = vi.spyOn(window, 'confirm');
  const onImport = vi.fn();
  render(<AddCards initialLink={null} onImport={onImport} />);
  const submit = async () => {
    await userEvent.clear(screen.getByLabelText('Add cards', { selector: 'textarea' }));
    await userEvent.paste(Array(90).fill('3x Drop Kick').join('\n'));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  };

  await submit();
  expect(screen.getByRole('alert').textContent).toBe('Add 270 cards to the table?');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onImport).not.toHaveBeenCalled();

  await submit();
  await userEvent.click(screen.getByRole('button', { name: 'Add them all' }));
  expect(onImport).toHaveBeenCalledOnce();
  expect(screen.getByRole('status').textContent).toBe('Added 270 cards.');
  expect(confirm).not.toHaveBeenCalled();
});
