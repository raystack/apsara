'use client';

import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react';
import { cx } from 'class-variance-authority';
import { type ComponentProps } from 'react';
import styles from '../dialog/dialog.module.css';
import { Flex } from '../flex';
import alertDialogStyles from './alert-dialog.module.css';

type FlexProps = ComponentProps<typeof Flex>;

export interface AlertDialogHeaderProps extends FlexProps {
  /** @default "column" */
  direction?: FlexProps['direction'];
  /** @default 3 */
  gap?: FlexProps['gap'];
}

export interface AlertDialogBodyProps extends FlexProps {
  /** @default "column" */
  direction?: FlexProps['direction'];
  /** @default 3 */
  gap?: FlexProps['gap'];
}

export interface AlertDialogFooterProps extends FlexProps {
  /** @default 5 */
  gap?: FlexProps['gap'];
  /** @default "end" */
  justify?: FlexProps['justify'];
}

export const AlertDialogHeader = ({
  className,
  ...props
}: AlertDialogHeaderProps) => (
  <Flex
    direction='column'
    gap={3}
    className={cx(styles.header, alertDialogStyles.header, className)}
    data-slot='alert-dialog-header'
    {...props}
  />
);

AlertDialogHeader.displayName = 'AlertDialog.Header';

export const AlertDialogFooter = ({
  className,
  ...props
}: AlertDialogFooterProps) => (
  <Flex
    gap={5}
    justify='end'
    className={cx(styles.footer, alertDialogStyles.footer, className)}
    data-slot='alert-dialog-footer'
    {...props}
  />
);

AlertDialogFooter.displayName = 'AlertDialog.Footer';

export const AlertDialogBody = ({
  className,
  ...props
}: AlertDialogBodyProps) => (
  <Flex
    direction='column'
    gap={3}
    className={cx(styles.body, alertDialogStyles.body, className)}
    data-slot='alert-dialog-body'
    {...props}
  />
);

AlertDialogBody.displayName = 'AlertDialog.Body';

export const AlertDialogTitle = ({
  className,
  ...props
}: AlertDialogPrimitive.Title.Props) => {
  return (
    <AlertDialogPrimitive.Title
      className={cx(styles.title, className)}
      data-slot='alert-dialog-title'
      {...props}
    />
  );
};

AlertDialogTitle.displayName = 'AlertDialog.Title';

export const AlertDialogDescription = ({
  className,
  ...props
}: AlertDialogPrimitive.Description.Props) => {
  return (
    <AlertDialogPrimitive.Description
      className={cx(styles.description, className)}
      data-slot='alert-dialog-description'
      {...props}
    />
  );
};

AlertDialogDescription.displayName = 'AlertDialog.Description';
