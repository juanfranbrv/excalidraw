import { vi } from "vitest";

import { resetUpdateNotice, showUpdateNotice } from "../awordz/updateNotice";

describe("update notice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    resetUpdateNotice();
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  const noticeText = () =>
    document.querySelector(".awordz-update span")?.textContent;

  it("shows the notice and reloads after a short delay", () => {
    const reload = vi.fn();
    showUpdateNotice(reload);
    expect(noticeText()).toMatch(/Recargando/);
    vi.advanceTimersByTime(1000);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("only shows one notice", () => {
    showUpdateNotice(vi.fn());
    showUpdateNotice(vi.fn());
    expect(document.querySelectorAll(".awordz-update").length).toBe(1);
  });

  it("waits until the person stops typing", () => {
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    textarea.focus();

    const reload = vi.fn();
    showUpdateNotice(reload);
    expect(noticeText()).toMatch(/cuando termines de escribir/);
    vi.advanceTimersByTime(10000);
    expect(reload).not.toHaveBeenCalled();

    textarea.blur();
    vi.advanceTimersByTime(3000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads right away from the button", () => {
    const reload = vi.fn();
    showUpdateNotice(reload);
    document.querySelector<HTMLButtonElement>(".awordz-update button")!.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
