import { toast, type ToastOptions } from "react-toastify";

const DEFAULT_OPTIONS: ToastOptions = {
  position: "top-right",
  autoClose: 4000,
  theme: "colored",
};

export function showSuccess(message: string): void {
  toast.success(message, DEFAULT_OPTIONS);
}

export function showError(message: string): void {
  toast.error(message, DEFAULT_OPTIONS);
}