import type { ModalProps } from 'antd';

export function modalLock(pending: boolean, close: () => void): ModalProps {
  return {
    closable: !pending,
    keyboard: !pending,
    mask: { closable: !pending },
    cancelButtonProps: { disabled: pending },
    onCancel: () => {
      if (!pending) close();
    },
  };
}
