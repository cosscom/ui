"use client";

import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

interface FileUploadRejection {
  file: File;
  code: "invalid-type" | "file-too-large" | "too-many-files" | "duplicate-file";
  message: string;
}

interface FileUploadOptions {
  accept?: string;
  maxSize?: number;
  maxFiles?: number;
  multiple?: boolean;
  disabled?: boolean;
  form?: string;
  value?: File[];
  defaultValue?: File[];
  onValueChange?: (files: File[]) => void;
  onFileReject?: (rejections: FileUploadRejection[]) => void;
}

interface FileUploadState {
  files: File[];
  rejections: FileUploadRejection[];
  isDragging: boolean;
}

interface FileUploadActions {
  inputRef: React.RefObject<HTMLInputElement | null>;
  pickerRef: React.RefObject<HTMLInputElement | null>;
  addFiles: (files: FileList | File[]) => void;
  removeFile: (file: File) => void;
  clearErrors: () => void;
  reconcileFieldError: (fieldMessage: string) => void;
  handleInvalid: (event: FormEvent<HTMLInputElement>) => void;
  openFileDialog: () => void;
  handleFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  handleDragEnter: (event: DragEvent<HTMLElement>) => void;
  handleDragLeave: (event: DragEvent<HTMLElement>) => void;
  handleDragOver: (event: DragEvent<HTMLElement>) => void;
  handleDrop: (event: DragEvent<HTMLElement>) => void;
  getFileId: (file: File) => string;
}

function sameFiles(first: File[], second: File[]): boolean {
  return (
    first.length === second.length &&
    first.every((file, index) => file === second[index])
  );
}

function accepts(file: File, accept: string): boolean {
  const types = accept
    .split(",")
    .map((type) => type.trim().toLowerCase())
    .filter(Boolean);
  return (
    types.length === 0 ||
    types.some((type) => {
      if (type === "*" || type === "*/*") return true;
      if (type.startsWith(".")) return file.name.toLowerCase().endsWith(type);
      const mime = file.type.toLowerCase();
      return type.endsWith("/*")
        ? mime.startsWith(type.slice(0, -1))
        : mime === type;
    })
  );
}

function useFileUpload({
  accept = "",
  maxSize = Number.POSITIVE_INFINITY,
  maxFiles = Number.POSITIVE_INFINITY,
  multiple = false,
  disabled = false,
  value,
  defaultValue = [],
  onValueChange,
  onFileReject,
}: FileUploadOptions = {}): readonly [FileUploadState, FileUploadActions] {
  const [uncontrolledFiles, setUncontrolledFiles] = useState(defaultValue);
  const [rejections, setRejections] = useState<FileUploadRejection[]>([]);
  const [nativeError, setNativeError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [, setRevision] = useState(0);
  const files = value ?? uncontrolledFiles;
  const controlled = value !== undefined;
  const filesRef = useRef(files);
  filesRef.current = files;
  const inputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const notifyingRef = useRef(false);
  const displacedMessage = useRef("");
  const retiredMessage = useRef("");
  const dragDepth = useRef(0);
  const initialFiles = useRef(defaultValue);
  const previousFiles = useRef(files);
  const synchronized = useRef<{ files: File[]; message: string }>({
    files: [],
    message: "",
  });
  const pending = useRef<{
    files: File[];
    rejections: FileUploadRejection[];
  } | null>(null);
  const ids = useRef(new WeakMap<File, string>());
  const nextId = useRef(0);

  const isDisabled = useCallback(
    (): boolean => disabled || Boolean(inputRef.current?.matches(":disabled")),
    [disabled],
  );

  useLayoutEffect(() => {
    if (!sameFiles(previousFiles.current, files)) {
      previousFiles.current = files;
      if (controlled) {
        if (pending.current && sameFiles(pending.current.files, files)) {
          setRejections(pending.current.rejections);
          pending.current = null;
        } else if (files.length === 0) {
          setRejections([]);
        }
      }
    }
  }, [controlled, files]);

  const commit = useCallback(
    (next: File[], errors: FileUploadRejection[]): void => {
      setNativeError("");
      const changed = !sameFiles(filesRef.current, next);
      if (!controlled) {
        filesRef.current = next;
        setUncontrolledFiles(next);
        setRejections(errors);
      } else {
        pending.current = { files: next, rejections: errors };
        if (errors.length > 0 || !changed) setRejections(errors);
      }
      setRevision((current) => current + 1);
      if (changed) onValueChange?.(next);
      if (errors.length > 0) onFileReject?.(errors);
    },
    [controlled, onFileReject, onValueChange],
  );

  const addFiles = useCallback(
    (incoming: FileList | File[]): void => {
      if (isDisabled() || incoming.length === 0) return;
      const current = filesRef.current;
      const accepted: File[] = multiple ? [...current] : [];
      const errors: FileUploadRejection[] = [];
      const limit = Math.max(
        0,
        Math.min(multiple ? Number.POSITIVE_INFINITY : 1, Math.floor(maxFiles)),
      );
      for (const file of Array.from(incoming)) {
        let error: Omit<FileUploadRejection, "file"> | undefined;
        if (!accepts(file, accept)) {
          error = {
            code: "invalid-type",
            message: `“${file.name}” is not an accepted file type.`,
          };
        } else if (file.size > maxSize) {
          error = {
            code: "file-too-large",
            message: `“${file.name}” exceeds the ${maxSize.toLocaleString()} byte limit.`,
          };
        } else if (accepted.includes(file)) {
          error = {
            code: "duplicate-file",
            message: `“${file.name}” is already selected.`,
          };
        } else if (accepted.length >= limit) {
          error = {
            code: "too-many-files",
            message: `“${file.name}” exceeds the ${limit} file limit.`,
          };
        }
        if (error) errors.push({ file, ...error });
        else accepted.push(file);
      }
      commit(!multiple && accepted.length === 0 ? current : accepted, errors);
    },
    [accept, commit, isDisabled, maxFiles, maxSize, multiple],
  );

  const removeFile = useCallback(
    (file: File): void => {
      if (isDisabled()) return;
      commit(
        filesRef.current.filter((item) => item !== file),
        [],
      );
    },
    [commit, isDisabled],
  );

  const clearErrors = useCallback((): void => {
    pending.current = null;
    setRejections([]);
    setNativeError("");
    setRevision((current) => current + 1);
  }, []);

  const validate = useCallback((): void => {
    const input = inputRef.current;
    if (!input) return;
    notifyingRef.current = true;
    try {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } finally {
      notifyingRef.current = false;
    }
  }, []);

  const reconcileFieldError = useCallback(
    (fieldMessage: string): void => {
      // A new error published by Field supersedes the saved application error.
      if (fieldMessage && fieldMessage !== displacedMessage.current) {
        displacedMessage.current = "";
      }
      const input = inputRef.current;
      if (
        !retiredMessage.current ||
        input?.validationMessage !== retiredMessage.current
      )
        return;
      // Field can restore the upload error it displaced when it retires its own.
      retiredMessage.current = "";
      input.setCustomValidity("");
      validate();
    },
    [validate],
  );

  // Run after each commit, including a declined controlled proposal or native reset.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const restoreFiles = !sameFiles(Array.from(input.files ?? []), files);
    if (restoreFiles) {
      const transfer = new DataTransfer();
      for (const file of files) transfer.items.add(file);
      input.files = transfer.files;
    }
    const message =
      rejections.map((error) => error.message).join("\n") ||
      (input.validity.valueMissing ? nativeError : "");
    const previousMessage = synchronized.current.message;
    const messageChanged = previousMessage !== message;
    if (
      !restoreFiles &&
      sameFiles(synchronized.current.files, files) &&
      !messageChanged
    )
      return;
    if (messageChanged) {
      const currentMessage = input.validity.customError
        ? input.validationMessage
        : "";
      if (message) {
        // Keep any Field error that this upload rejection temporarily replaces.
        if (currentMessage !== previousMessage) {
          displacedMessage.current = currentMessage;
        }
        retiredMessage.current = "";
        input.setCustomValidity(message);
      } else if (currentMessage && currentMessage !== previousMessage) {
        // Field still owns a blocking error while its validator runs again.
        retiredMessage.current = previousMessage;
      } else {
        retiredMessage.current = "";
        input.setCustomValidity(
          currentMessage === previousMessage ? displacedMessage.current : "",
        );
      }
      if (!message) displacedMessage.current = "";
    }
    synchronized.current = { files, message };
    validate();
  });

  const resetRef = useRef((): void => {});
  resetRef.current = (): void => {
    const changed = !sameFiles(filesRef.current, initialFiles.current);
    pending.current = null;
    setRejections([]);
    setNativeError("");
    setIsDragging(false);
    dragDepth.current = 0;
    if (!controlled) {
      filesRef.current = initialFiles.current;
      setUncontrolledFiles(initialFiles.current);
    }
    if (changed) onValueChange?.(initialFiles.current);
    setRevision((current) => current + 1);
  };
  useLayoutEffect(() => {
    const root = inputRef.current?.getRootNode();
    if (!root) return;
    let mounted = true;
    const reset = (event: Event): void => {
      // The browser can associate the input with a form after it mounts.
      if (event.target !== inputRef.current?.form) return;
      queueMicrotask(() => {
        if (mounted && !event.defaultPrevented) resetRef.current();
      });
    };
    root.addEventListener("reset", reset, true);
    return (): void => {
      mounted = false;
      root.removeEventListener("reset", reset, true);
    };
  }, []);

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      if (notifyingRef.current) {
        // FieldControl still receives this event, but applications must not
        // interpret an internal validation notification as a user change.
        event.stopPropagation();
        return;
      }
      if (event.currentTarget.files) addFiles(event.currentTarget.files);
    },
    [addFiles],
  );

  const handleInvalid = useCallback(
    (event: FormEvent<HTMLInputElement>): void => {
      const input = event.currentTarget;
      // Report an untouched required field without caching our own or Field's
      // custom messages, which must disappear when their owner resolves them.
      if (input.validity.valueMissing && !input.validity.customError) {
        setNativeError(input.validationMessage);
      }
      validate();
    },
    [validate],
  );

  const openFileDialog = useCallback((): void => {
    const picker = pickerRef.current;
    if (isDisabled() || !picker) return;
    // The chooser is unnamed. Clearing it cannot remove committed form files,
    // and selecting the same file again will still produce a change event.
    picker.value = "";
    picker.click();
  }, [isDisabled]);

  const handleDragEnter = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      if (
        isDisabled() ||
        !Array.from(event.dataTransfer.types).includes("Files")
      )
        return;
      event.preventDefault();
      dragDepth.current++;
      setIsDragging(true);
    },
    [isDisabled],
  );
  const handleDragLeave = useCallback(
    (_event: DragEvent<HTMLElement>): void => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDragging(false);
    },
    [],
  );
  const handleDragOver = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      if (
        isDisabled() ||
        !Array.from(event.dataTransfer.types).includes("Files")
      )
        return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    [isDisabled],
  );
  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) return;
      event.preventDefault();
      event.stopPropagation();
      dragDepth.current = 0;
      setIsDragging(false);
      addFiles(event.dataTransfer.files);
    },
    [addFiles],
  );
  const getFileId = useCallback((file: File): string => {
    let id = ids.current.get(file);
    if (!id) {
      id = String(nextId.current++);
      ids.current.set(file, id);
    }
    return id;
  }, []);

  return [
    { files, rejections, isDragging },
    {
      inputRef,
      pickerRef,
      addFiles,
      removeFile,
      clearErrors,
      reconcileFieldError,
      handleInvalid,
      openFileDialog,
      handleFileChange,
      handleDragEnter,
      handleDragLeave,
      handleDragOver,
      handleDrop,
      getFileId,
    },
  ] as const;
}

export { useFileUpload };
export type {
  FileUploadOptions,
  FileUploadState,
  FileUploadActions,
  FileUploadRejection,
};
