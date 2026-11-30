// Separate process: the regular suite mocks UI modules globally.
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ReactElement } from "react";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createRef, StrictMode, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { Field, FieldControl, FieldError, FieldLabel, FieldDescription } =
  await import("../../src/components/field");
const {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
  FileUploadList,
  FileUploadItem,
} = await import("../../src/components/file-upload");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const pdf = (name = "report.pdf", size = 3): File =>
  new File(["a".repeat(size)], name, { type: "application/pdf" });

async function mount(element: ReactElement): Promise<void> {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(element));
}

function Example(props: React.ComponentProps<typeof FileUpload>): ReactElement {
  return (
    <form>
      <Field validationMode="onChange">
        <FieldLabel>Attachments</FieldLabel>
        <FieldDescription>PDF files only</FieldDescription>
        <FileUpload accept=".pdf" name="attachments" {...props}>
          <FileUploadDropzone>
            Drop files or <FileUploadTrigger>Browse</FileUploadTrigger>
          </FileUploadDropzone>
          <FileUploadList />
        </FileUpload>
        <FieldError />
      </Field>
      <button type="reset">Reset</button>
    </form>
  );
}

function input(): HTMLInputElement {
  const element =
    container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!element) throw new Error("File input missing");
  return element;
}

function picker(): HTMLInputElement {
  const element = container.querySelector<HTMLInputElement>(
    '[data-slot="file-upload-picker"]',
  );
  if (!element) throw new Error("File picker missing");
  return element;
}

function dispatchSelection(files: File[]): void {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  const element = picker();
  element.files = transfer.files;
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

async function choose(...files: File[]): Promise<void> {
  await act(async () => dispatchSelection(files));
}

async function click(label: string): Promise<void> {
  const button = [...container.querySelectorAll("button")].find(
    (el) => el.textContent === label || el.getAttribute("aria-label") === label,
  );
  if (!button) throw new Error(`Button ${label} missing`);
  await act(async () => button.click());
}

function names(): string[] {
  return Array.from(
    container.querySelectorAll('[data-slot="file-upload-item"]'),
  ).map((item) => item.getAttribute("data-file-name") ?? "");
}

function submittedNames(): string[] {
  const form = container.querySelector("form");
  if (!form) throw new Error("Form missing");
  return new FormData(form)
    .getAll("attachments")
    .filter(
      (value): value is File => typeof value !== "string" && value.size > 0,
    )
    .map((file) => file.name);
}

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
});
afterAll(async () => GlobalRegistrator.unregister());

describe("FileUpload", () => {
  test("submits only the files remaining after removal", async () => {
    await mount(<Example multiple />);
    await choose(pdf("a.pdf"), pdf("b.pdf"));
    await click("Remove a.pdf");
    expect(names()).toEqual(["b.pdf"]);
    expect(submittedNames()).toEqual(["b.pdf"]);
  });

  test("preserves the valid selection when its replacement is invalid", async () => {
    await mount(<Example />);
    await choose(pdf());
    await choose(new File(["text"], "bad.txt", { type: "text/plain" }));
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual(["report.pdf"]);
    expect(input().validity.customError).toBe(true);
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent,
    ).toContain("bad.txt");
  });

  test("accepts files that fit and reports each excess file", async () => {
    await mount(<Example multiple maxFiles={2} />);
    await choose(pdf("a.pdf"));
    await choose(pdf("b.pdf"), pdf("c.pdf"));
    expect(names()).toEqual(["a.pdf", "b.pdf"]);
    expect(submittedNames()).toEqual(["a.pdf", "b.pdf"]);
    expect(input().checkValidity()).toBe(false);
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent,
    ).toContain("c.pdf");
    await click("Remove a.pdf");
    expect(input().checkValidity()).toBe(true);
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
  });

  test("rejects invalid candidates before counting remaining capacity", async () => {
    await mount(<Example multiple maxFiles={1} />);
    await choose(new File(["bad"], "bad.txt"), pdf());
    expect(names()).toEqual(["report.pdf"]);
    expect(input().validity.customError).toBe(true);
  });

  test("accepts the exact size boundary and case-insensitive extensions", async () => {
    await mount(<Example multiple maxSize={3} />);
    await choose(pdf("small.PDF", 3), pdf("large.pdf", 4));
    expect(names()).toEqual(["small.PDF"]);
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent,
    ).toContain("large.pdf");
  });

  test("does not replace committed files when a controlled parent declines an update", async () => {
    const original = pdf("original.pdf");
    const proposals: File[][] = [];
    await mount(
      <Example
        value={[original]}
        onValueChange={(files) => proposals.push(files)}
      />,
    );
    await choose(pdf("other.pdf"));
    expect(proposals.map((files) => files.map((file) => file.name))).toEqual([
      ["other.pdf"],
    ]);
    expect(names()).toEqual(["original.pdf"]);
    expect(submittedNames()).toEqual(["original.pdf"]);
  });

  test("notifies once in Strict Mode and reflects external controlled updates", async () => {
    let calls = 0;
    let update: ((files: File[]) => void) | undefined;
    function Controlled(): ReactElement {
      const [value, setValue] = useState<File[]>([]);
      update = setValue;
      return (
        <Example
          value={value}
          onValueChange={(files) => {
            calls++;
            setValue(files);
          }}
        />
      );
    }
    await mount(
      <StrictMode>
        <Controlled />
      </StrictMode>,
    );
    await choose(pdf());
    expect(calls).toBe(1);
    await act(async () => update?.([]));
    expect(names()).toEqual([]);
    expect(submittedNames()).toEqual([]);
  });

  test("drop uses the same validation and native form values", async () => {
    await mount(<Example multiple maxFiles={1} />);
    await act(async () => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(pdf());
      dataTransfer.items.add(pdf("excess.pdf"));
      const dropzone = container.querySelector(
        '[data-slot="file-upload-dropzone"]',
      );
      // Happy DOM's DragEvent ignores dataTransfer and its transfer types omit Files.
      Object.defineProperty(dataTransfer, "types", { value: ["Files"] });
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
      dropzone?.dispatchEvent(event);
    });
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual(["report.pdf"]);
    expect(input().validity.customError).toBe(true);
  });

  test("restores default files on reset and clears rejection errors", async () => {
    await mount(<Example defaultValue={[pdf("default.pdf")]} />);
    await choose(pdf("replacement.pdf"));
    await choose(new File(["bad"], "bad.txt"));
    await act(async () => {
      container.querySelector("form")?.reset();
      await Promise.resolve();
    });
    expect(names()).toEqual(["default.pdf"]);
    expect(submittedNames()).toEqual(["default.pdf"]);
    expect(input().validity.customError).toBe(false);
  });

  test("restores the native FileList even if reset does not change the default selection", async () => {
    await mount(<Example defaultValue={[pdf("default.pdf")]} />);
    await act(async () => {
      container.querySelector("form")?.reset();
      await Promise.resolve();
    });
    expect(submittedNames()).toEqual(["default.pdf"]);
  });

  test("keeps selection on picker cancellation", async () => {
    await mount(<Example defaultValue={[pdf()]} />);
    await act(async () =>
      picker().dispatchEvent(new Event("cancel", { bubbles: true })),
    );
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual(["report.pdf"]);
  });

  test("notifies the owner when an uncontrolled reset changes the selection", async () => {
    const updates: string[][] = [];
    await mount(
      <Example
        defaultValue={[pdf("default.pdf")]}
        onValueChange={(files) => updates.push(files.map((file) => file.name))}
      />,
    );
    await choose(pdf("other.pdf"));
    await act(async () => {
      container.querySelector("form")?.reset();
      await Promise.resolve();
    });
    expect(updates).toEqual([["other.pdf"], ["default.pdf"]]);
  });

  test("retains a rejection until a controlled proposal is actually accepted", async () => {
    await mount(
      <Example value={[pdf("original.pdf")]} onValueChange={() => {}} />,
    );
    await choose(new File(["bad"], "bad.txt"));
    await choose(pdf("valid.pdf"));
    expect(input().validity.customError).toBe(true);
    expect(names()).toEqual(["original.pdf"]);
  });

  test("balances nested file drag events and ignores text drags", async () => {
    await mount(<Example />);
    const dropzone = container.querySelector<HTMLElement>(
      '[data-slot="file-upload-dropzone"]',
    );
    const trigger = container.querySelector<HTMLElement>(
      '[data-slot="file-upload-trigger"]',
    );
    if (!dropzone || !trigger) throw new Error("Drop target missing");
    async function drag(
      target: HTMLElement,
      type: string,
      types: string[],
      relatedTarget: HTMLElement | null = null,
    ): Promise<void> {
      await act(async () => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperties(event, {
          dataTransfer: { value: { types } },
          relatedTarget: { value: relatedTarget },
        });
        target.dispatchEvent(event);
      });
    }
    await drag(dropzone, "dragenter", ["text/plain"]);
    expect(dropzone.hasAttribute("data-dragging")).toBe(false);
    await drag(dropzone, "dragenter", ["Files"]);
    await drag(trigger, "dragenter", ["Files"]);
    await drag(trigger, "dragleave", ["Files"], dropzone);
    expect(dropzone.hasAttribute("data-dragging")).toBe(true);
    await drag(dropzone, "dragleave", ["Files"]);
    expect(dropzone.hasAttribute("data-dragging")).toBe(false);
  });

  test("honors inherited Field disabled state for removal and submission", async () => {
    // Native disabled-fieldset inheritance is verified in a real browser;
    // Happy DOM does not implement it in :disabled or FormData.
    await mount(
      <form>
        <Field disabled>
          <FileUpload name="attachments" defaultValue={[pdf()]}>
            <FileUploadTrigger>Browse</FileUploadTrigger>
            <FileUploadList />
          </FileUpload>
        </Field>
      </form>,
    );
    await click("Remove report.pdf");
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual([]);
  });

  test("uses the supplied progress without changing selection", async () => {
    const file = pdf();
    await mount(
      <FileUpload defaultValue={[file]}>
        <FileUploadList>
          {(item) => <FileUploadItem file={item} progress={42} />}
        </FileUploadList>
      </FileUpload>,
    );
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuenow"),
    ).toBe("42");
    expect(names()).toEqual(["report.pdf"]);
  });

  test("associates rejection messages with the visible trigger", async () => {
    await mount(<Example required />);
    await choose(new File(["bad"], "bad.txt"));
    const trigger = container.querySelector(
      '[data-slot="file-upload-trigger"]',
    );
    const error = container.querySelector('[data-slot="field-error"]');
    expect(trigger?.getAttribute("aria-invalid")).toBe("true");
    expect(trigger?.getAttribute("aria-describedby")?.split(" ")).toContain(
      error?.id,
    );
    await act(async () => input().focus());
    expect(document.activeElement).toBe(trigger);
    expect(input().getAttribute("aria-hidden")).toBe("true");
  });

  test("accepts MIME families and extension matches when MIME is empty", async () => {
    await mount(<Example multiple accept="image/*,.pdf" />);
    await choose(
      new File(["png"], "photo.png", { type: "image/png" }),
      new File(["pdf"], "report.PDF"),
      new File(["bad"], "bad.txt", { type: "text/plain" }),
    );
    expect(names()).toEqual(["photo.png", "report.PDF"]);
    expect(input().validity.customError).toBe(true);
  });

  test("restores declined controlled input after a parent rerender", async () => {
    const original = pdf("original.pdf");
    let refresh: (() => void) | undefined;
    function Controlled(): ReactElement {
      const [, setVersion] = useState(0);
      refresh = () => setVersion((value) => value + 1);
      return <Example value={[original]} onValueChange={() => {}} />;
    }
    await mount(<Controlled />);
    await choose(pdf("declined.pdf"));
    await act(async () => refresh?.());
    expect(submittedNames()).toEqual(["original.pdf"]);
  });

  test("respects explicit form association and its reset event", async () => {
    await mount(
      <>
        <form id="external-form" />
        <Field validationMode="onChange">
          <FileUpload
            form="external-form"
            name="attachments"
            defaultValue={[pdf("default.pdf")]}
          >
            <FileUploadTrigger>Browse</FileUploadTrigger>
            <FileUploadList />
          </FileUpload>
        </Field>
      </>,
    );
    await choose(pdf("other.pdf"));
    expect(submittedNames()).toEqual(["other.pdf"]);
    await act(async () => {
      container.querySelector("form")?.reset();
      await Promise.resolve();
    });
    expect(submittedNames()).toEqual(["default.pdf"]);
  });

  test("keeps files cleared after resetting a form that mounted later", async () => {
    const submissions: string[][] = [];
    function LateForm(): ReactElement {
      const [showForm, setShowForm] = useState(false);
      const [version, setVersion] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setShowForm(true)}>
            Show form
          </button>
          <button
            type="button"
            onClick={() => setVersion((value) => value + 1)}
          >
            Rerender
          </button>
          <FileUpload
            form="late-form"
            name="attachments"
            data-version={version}
          >
            <FileUploadList />
          </FileUpload>
          {showForm && (
            <form
              id="late-form"
              onSubmit={(event) => {
                event.preventDefault();
                submissions.push(submittedNames());
              }}
            >
              <button type="reset">Reset</button>
            </form>
          )}
        </>
      );
    }
    await mount(<LateForm />);
    expect(input().form).toBeNull();
    await click("Show form");
    await choose(pdf());
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual(["report.pdf"]);

    await click("Reset");
    await click("Rerender");
    const form = input().form;
    if (!form) throw new Error("Form missing");
    await act(async () => form.requestSubmit());
    expect({ listed: names(), submitted: submissions }).toEqual({
      listed: [],
      submitted: [[]],
    });
  });

  test("a nested trigger opens once and a remove button never submits", async () => {
    await mount(<Example defaultValue={[pdf()]} />);
    let opened = 0;
    let submitted = 0;
    const chooser =
      container.querySelector<HTMLInputElement>(
        '[data-slot="file-upload-picker"]',
      ) ?? input();
    chooser.addEventListener("click", (event) => {
      event.preventDefault();
      opened++;
    });
    container.querySelector("form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      submitted++;
    });
    await click("Browse");
    await click("Remove report.pdf");
    expect(opened).toBe(1);
    expect(submitted).toBe(0);
  });

  test("reopens an empty chooser without clearing the committed form files", async () => {
    await mount(<Example defaultValue={[pdf()]} />);
    const chooser = container.querySelector<HTMLInputElement>(
      '[data-slot="file-upload-picker"]',
    );
    expect(chooser).not.toBeNull();
    if (!chooser) return;
    const transfer = new DataTransfer();
    transfer.items.add(pdf());
    chooser.files = transfer.files;
    chooser.addEventListener("click", (event) => event.preventDefault());
    await click("Browse");
    expect(chooser.files?.length).toBe(0);
    expect(submittedNames()).toEqual(["report.pdf"]);
    await act(async () =>
      chooser.dispatchEvent(new Event("cancel", { bubbles: true })),
    );
    expect(names()).toEqual(["report.pdf"]);
    expect(submittedNames()).toEqual(["report.pdf"]);
  });

  test("does not publish internal validation changes to a parent form handler", async () => {
    let changes = 0;
    function Parent(): ReactElement {
      const [, refresh] = useState(0);
      return (
        <div
          onChange={() => {
            changes++;
            if (changes < 5) refresh((version) => version + 1);
          }}
        >
          <Example />
        </div>
      );
    }
    await mount(<Parent />);
    expect(changes).toBe(0);
    await choose(pdf());
    expect(changes).toBe(1);
  });

  test("keeps a blocking rejection when an older controlled proposal arrives late", async () => {
    const proposals: File[][] = [];
    let update: ((files: File[]) => void) | undefined;
    function Parent(): ReactElement {
      const [files, setFiles] = useState<File[]>([]);
      update = setFiles;
      return (
        <Example
          multiple
          value={files}
          onValueChange={(next) => proposals.push(next)}
        />
      );
    }
    await mount(<Parent />);
    await choose(pdf("a.pdf"), new File(["bad"], "bad.txt"));
    await choose(pdf("c.pdf"));
    const [first, second] = proposals;
    if (!first || !second) throw new Error("Controlled proposals missing");
    await act(async () => update?.(first));
    expect(names()).toEqual(["a.pdf"]);
    expect(input().validity.customError).toBe(true);
    await act(async () => update?.(second));
    expect(names()).toEqual(["c.pdf"]);
    expect(input().validity.customError).toBe(false);
  });

  test("restores keyboard focus when a controlled removal commits later", async () => {
    let update: ((files: File[]) => void) | undefined;
    let proposal: File[] = [];
    function Parent(): ReactElement {
      const [files, setFiles] = useState([pdf()]);
      update = setFiles;
      return (
        <Example
          value={files}
          onValueChange={(next) => {
            proposal = next;
          }}
        />
      );
    }
    await mount(<Parent />);
    const remove = container.querySelector<HTMLButtonElement>(
      '[aria-label="Remove report.pdf"]',
    );
    await act(async () => remove?.focus());
    await click("Remove report.pdf");
    expect(document.activeElement).toBe(remove);
    await act(async () => update?.(proposal));
    expect(document.activeElement).toBe(
      container.querySelector('[data-slot="file-upload-trigger"]'),
    );
  });

  test("shows a required error and visible focus after native validation", async () => {
    await mount(<Example required />);
    await act(async () => {
      expect(input().checkValidity()).toBe(false);
    });
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent
        ?.length ?? 0,
    ).toBeGreaterThan(0);
    expect(
      document.activeElement ===
        container.querySelector('[data-slot="file-upload-trigger"]'),
    ).toBe(true);
  });

  test("clears a required error when the controlled owner supplies a file", async () => {
    let update: ((files: File[]) => void) | undefined;
    function Parent(): ReactElement {
      const [files, setFiles] = useState<File[]>([]);
      update = setFiles;
      return <Example required value={files} onValueChange={setFiles} />;
    }
    await mount(<Parent />);
    await act(async () => {
      expect(input().checkValidity()).toBe(false);
    });
    expect(container.querySelector('[data-slot="field-error"]')).not.toBeNull();
    await act(async () => update?.([pdf()]));
    expect(submittedNames()).toEqual(["report.pdf"]);
    expect(input().validity.valid).toBe(true);
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
  });

  test("clears a rejection after controlled acceptance even if validation ran while pending", async () => {
    let update: ((files: File[]) => void) | undefined;
    let proposal: File[] = [];
    function Parent(): ReactElement {
      const [files, setFiles] = useState<File[]>([]);
      update = setFiles;
      return (
        <Example
          value={files}
          onValueChange={(next) => {
            proposal = next;
          }}
        />
      );
    }
    await mount(<Parent />);
    await choose(new File(["bad"], "bad.txt"));
    await choose(pdf());
    await act(async () => {
      expect(input().checkValidity()).toBe(false);
    });
    await act(async () => update?.(proposal));
    expect(submittedNames()).toEqual(["report.pdf"]);
    expect(input().validity.valid).toBe(true);
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
  });

  test("preserves Field.validate errors in native validity and clears them on recovery", async () => {
    let rejected = true;
    await mount(
      <form>
        <Field
          validationMode="onChange"
          validate={() =>
            rejected ? "Application rejected this upload" : undefined
          }
        >
          <FileUpload name="attachments">
            <FileUploadTrigger>Browse</FileUploadTrigger>
          </FileUpload>
          <FieldError />
        </Field>
      </form>,
    );
    await choose(pdf());
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent,
    ).toContain("Application rejected");
    expect(input().validity.customError).toBe(true);
    await act(async () => {
      expect(container.querySelector("form")?.checkValidity()).toBe(false);
    });
    rejected = false;
    await choose(pdf("replacement.pdf"));
    expect(input().validity.valid).toBe(true);
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
    expect(submittedNames()).toEqual(["replacement.pdf"]);
  });

  test("blocks native submission until debounced Field validation accepts a replacement", async () => {
    const debounce = 50;
    let acceptsFile = false;
    let validationCalls = 0;
    const waitForValidation = async (): Promise<void> => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, debounce + 20));
      });
    };
    await mount(
      <form>
        <Field
          validationMode="onChange"
          validationDebounceTime={debounce}
          validate={() => {
            validationCalls++;
            return acceptsFile ? undefined : "Application rejected this upload";
          }}
        >
          <FileUpload name="attachments">
            <FileUploadTrigger>Browse</FileUploadTrigger>
          </FileUpload>
          <FieldError />
        </Field>
      </form>,
    );
    await choose(pdf());
    await waitForValidation();
    expect(validationCalls).toBe(1);
    expect(input().validity.customError).toBe(true);

    acceptsFile = true;
    act(() => dispatchSelection([pdf("replacement.pdf")]));
    expect(submittedNames()).toEqual(["replacement.pdf"]);
    expect(validationCalls).toBe(1);
    act(() => {
      expect(container.querySelector("form")?.checkValidity()).toBe(false);
    });

    await waitForValidation();
    expect(validationCalls).toBe(2);
    expect(input().validity.valid).toBe(true);
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
  });

  test.each([
    "FieldControl",
    "FileUpload",
    "FileUpload (rapid retry)",
    "FileUpload (application error resolved)",
  ] as const)("%s blocks submission while an application error awaits revalidation after replacement", async (component) => {
    const upload = component !== "FieldControl";
    const errorResolved =
      component === "FileUpload (application error resolved)";
    const waitAfterRejection = component === "FileUpload" || errorResolved;
    const debounce = 50;
    let calls = 0;
    let rejectsFirstFile = true;
    const submissions: string[][] = [];
    const waitForValidation = async (): Promise<void> => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, debounce + 20));
      });
    };
    const select = (file: File): void => {
      act(() => {
        if (upload) {
          dispatchSelection([file]);
        } else {
          const transfer = new DataTransfer();
          transfer.items.add(file);
          input().files = transfer.files;
          input().dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    };

    await mount(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submissions.push(submittedNames());
        }}
      >
        <Field
          validationMode="onChange"
          validationDebounceTime={debounce}
          validate={() => {
            calls++;
            return !rejectsFirstFile ||
              input().files?.[0]?.name === "replacement.pdf"
              ? undefined
              : "Application rejected this upload";
          }}
        >
          {upload ? (
            <FileUpload accept=".pdf" name="attachments">
              <FileUploadTrigger>Browse</FileUploadTrigger>
            </FileUpload>
          ) : (
            <FieldControl accept=".pdf" name="attachments" type="file" />
          )}
          <FieldError />
        </Field>
      </form>,
    );
    const form = input().form;
    if (!form) throw new Error("Form missing");
    select(pdf("first.pdf"));
    await waitForValidation();
    expect(input().validationMessage).toBe("Application rejected this upload");

    if (upload) {
      if (errorResolved) rejectsFirstFile = false;
      select(new File(["text"], "invalid.txt", { type: "text/plain" }));
      expect(input().validationMessage).toContain("invalid.txt");
      expect(submittedNames()).toEqual(["first.pdf"]);
      if (waitAfterRejection) {
        await waitForValidation();
        expect(input().validationMessage).toContain(
          errorResolved ? "invalid.txt" : "Application rejected this upload",
        );
      }
    }

    select(pdf("replacement.pdf"));
    expect(calls).toBe(waitAfterRejection ? 2 : 1);
    if (!errorResolved) {
      act(() => form.requestSubmit());
      expect(submissions).toEqual([]);
    }

    await waitForValidation();
    expect(input().validity.valid).toBe(true);
    await act(async () => form.requestSubmit());
    expect(submissions).toEqual([["replacement.pdf"]]);
    if (container.querySelector('[data-slot="field-error"]')) {
      await waitForValidation();
    }
    expect(container.querySelector('[data-slot="field-error"]')).toBeNull();
  });

  test("lets a consumer focus the Trigger through its button ref", async () => {
    const ref = createRef<HTMLButtonElement>();
    await mount(
      <FileUpload>
        <FileUploadTrigger ref={ref}>Browse</FileUploadTrigger>
      </FileUpload>,
    );
    expect(ref.current).not.toBeNull();
    await act(async () => ref.current?.focus());
    expect(document.activeElement).toBe(
      container.querySelector('[data-slot="file-upload-trigger"]'),
    );
  });

  test("clears an image preview when a stable Item changes to a non-image file", async () => {
    let replace: (() => void) | undefined;
    function Parent(): ReactElement {
      const [file, setFile] = useState(
        new File(["image"], "avatar.png", { type: "image/png" }),
      );
      replace = () => setFile(pdf());
      return (
        <FileUpload value={[file]}>
          <FileUploadItem file={file} />
        </FileUpload>
      );
    }
    await mount(<Parent />);
    expect(container.querySelector("img")).not.toBeNull();
    await act(async () => replace?.());
    expect(names()).toEqual(["report.pdf"]);
    expect(container.querySelector("img")).toBeNull();
  });
});
