import { MatTableModule } from '@angular/material/table';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { TableCard } from './table-card';

const rows = [
  { code: '497', name: '1000-lecia PP/Bitwy Białostockiej', zone: '1' },
  { code: '500', name: '1000-lecia PP/Gen. Maczka NŻ', zone: '1' },
  { code: '1201', name: 'Kulikówka', zone: '2' },
];

const meta: Meta<TableCard> = {
  title: 'Building blocks/Table card',
  component: TableCard,
  decorators: [(story) => ({ ...story(), moduleMetadata: { imports: [MatTableModule] } })],
  args: {
    rows: rows.length,
    loading: false,
    empty: 'No stops match.',
    loadingLabel: 'Loading stops',
  },
  render: (args) => ({
    props: { ...args, data: args.rows ? rows : [], columns: ['code', 'name', 'zone'] },
    template: `<app-table-card [rows]="rows" [loading]="loading" [empty]="empty" [loadingLabel]="loadingLabel">
      <table mat-table [dataSource]="data">
        <ng-container matColumnDef="code">
          <th mat-header-cell *matHeaderCellDef>Code</th>
          <td mat-cell *matCellDef="let s" class="num">{{ s.code }}</td>
        </ng-container>
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>Name</th>
          <td mat-cell *matCellDef="let s">{{ s.name }}</td>
        </ng-container>
        <ng-container matColumnDef="zone">
          <th mat-header-cell *matHeaderCellDef>Zone</th>
          <td mat-cell *matCellDef="let s">{{ s.zone }}</td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns"></tr>
      </table>
    </app-table-card>`,
  }),
};
export default meta;

type Story = StoryObj<TableCard>;

export const Rows: Story = {};
/** Newer rows loading over the shown ones: the rows fade, on purpose below full contrast while they are stale. */
export const Reloading: Story = {
  args: { loading: true },
  parameters: { a11y: { config: { rules: [{ id: 'color-contrast', enabled: false }] } } },
};
/** The first rows loading: a loading bar in their place. */
export const FirstLoad: Story = { args: { rows: 0, loading: true } };
export const Empty: Story = { args: { rows: 0 } };
