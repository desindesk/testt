// jsdom has no ResizeObserver. Ant Design measures some components (TextArea autosize, Tabs) with one;
// in a unit test nothing is laid out, so an observer that never fires is the faithful stand-in.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Nothing is laid out in jsdom, so there is nothing to scroll to.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => undefined;
