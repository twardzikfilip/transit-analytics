import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { EmptyState } from './empty-state';
import { FilterBar } from './filter-bar';
import { PageHeader } from './page-header';

/** The small blocks of a page: its header row, a row of filters, and the text for nothing to show. */
const meta: Meta = {
  title: 'Building blocks/Page parts',
  decorators: [
    (story) => ({
      ...story(),
      moduleMetadata: {
        imports: [PageHeader, FilterBar, EmptyState, MatFormField, MatLabel, MatInput],
      },
    }),
  ],
};
export default meta;

type Story = StoryObj;

export const Header: Story = {
  render: () => ({
    template: `<app-page-header>
      Trips scheduled to run 1 Dec, 19:33 – 2 Dec, 19:33
      <button header-actions type="button">New user</button>
    </app-page-header>`,
  }),
};

export const Filters: Story = {
  render: () => ({
    template: `<app-filter-bar>
      <mat-form-field appearance="outline">
        <mat-label>Search</mat-label>
        <input matInput type="search" placeholder="Name or code" />
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Bus</mat-label>
        <input matInput type="search" />
      </mat-form-field>
    </app-filter-bar>`,
  }),
};

export const Empty: Story = {
  render: () => ({
    template: `<app-empty-state>No trip in the window matches “xyz”.</app-empty-state>`,
  }),
};
