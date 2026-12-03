import { MAT_SNACK_BAR_DATA, MatSnackBarRef } from '@angular/material/snack-bar';
import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { ErrorToast, ToastMessage } from './error-toasts';

/** A toast's content, as the snack bar shows it in the corner (its dark red box is the snack bar's own). */
const toast = (message: ToastMessage) =>
  applicationConfig({
    providers: [
      { provide: MAT_SNACK_BAR_DATA, useValue: message },
      { provide: MatSnackBarRef, useValue: { dismiss: () => undefined } },
    ],
  });

const meta: Meta<ErrorToast> = {
  title: 'Building blocks/Error toast',
  component: ErrorToast,
  render: () => ({
    template: `<div style="display: inline-block; padding: 0.75rem 1rem; border-radius: var(--radius); background: #b02a37; color: #fff">
      <app-error-toast />
    </div>`,
  }),
};
export default meta;

type Story = StoryObj<ErrorToast>;

export const ServerError: Story = {
  decorators: [toast({ title: 'Server error (500)', message: 'Database unavailable' })],
};

export const NoConnection: Story = {
  decorators: [
    toast({
      title: 'No connection',
      message: "The server can't be reached. Try again in a moment.",
    }),
  ],
};
