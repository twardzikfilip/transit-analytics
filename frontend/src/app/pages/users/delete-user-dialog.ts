import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { t } from '../../core/i18n/t';

/** Asks before a user is deleted; closes with true to delete. */
@Component({
  selector: 'app-delete-user-dialog',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatButton],
  template: `
    <h2 mat-dialog-title>{{ t('users.deleteTitle') }}</h2>
    <mat-dialog-content>
      <p>{{ t('users.deleteQuestion', { name: data.username }) }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" class="cancel" (click)="ref.close(false)">
        {{ t('users.cancel') }}
      </button>
      <button matButton="filled" type="button" class="delete" (click)="ref.close(true)">
        {{ t('users.delete') }}
      </button>
    </mat-dialog-actions>
  `,
  styleUrl: './dialog.scss',
})
export class DeleteUserDialog {
  protected readonly t = t;
  protected readonly ref = inject<MatDialogRef<DeleteUserDialog, boolean>>(MatDialogRef);
  protected readonly data = inject<{ username: string }>(MAT_DIALOG_DATA);
}
