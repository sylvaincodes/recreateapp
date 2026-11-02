import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

afterEach(() => {
  cleanup()
})

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined
}

if (typeof CSS === "undefined") {
  Object.defineProperty(globalThis, "CSS", {
    value: {},
    configurable: true,
  })
}

if (!CSS.escape) {
  CSS.escape = (value: string) => value.replace(/["\\]/g, "\\$&")
}
