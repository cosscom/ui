// Runs in its own `bun test` process (see the root `test` script) because it
// registers a global DOM.
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { useCopyToClipboard } = await import(
  "../../src/hooks/use-copy-to-clipboard"
);

type Result = ReturnType<typeof useCopyToClipboard>;

let result: Result;
const clipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard",
);
const roots: ReturnType<typeof createRoot>[] = [];

function Probe(): null {
  result = useCopyToClipboard();
  return null;
}

async function mount(): Promise<void> {
  const root = createRoot(document.createElement("div"));
  roots.push(root);
  await act(async () => {
    root.render(<Probe />);
  });
}

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value,
  });
}

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
  }
  if (clipboardDescriptor) {
    Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("useCopyToClipboard", () => {
  test("does nothing when the Clipboard API is unavailable", async () => {
    setClipboard(undefined);
    await mount();

    expect(() => result.copyToClipboard("hello")).not.toThrow();
    expect(result.isCopied).toBe(false);
  });
});
