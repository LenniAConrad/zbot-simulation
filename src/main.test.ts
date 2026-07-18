import { describe, expect, it, vi } from 'vitest'
import { mountApp } from './main'

describe('mountApp', () => {
  it('boots and renders simulation shell', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      return {
        setTransform: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        stroke: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        fill: vi.fn(),
        closePath: vi.fn(),
        fillText: vi.fn(),
      } as unknown as CanvasRenderingContext2D
    })

    const root = document.createElement('div')
    document.body.appendChild(root)

    const app = mountApp(root)

    const canvas = root.querySelector<HTMLCanvasElement>('#engine-canvas')
    const startButton = root.querySelector<HTMLButtonElement>('#start-stop-btn')
    const demoButton = root.querySelector<HTMLButtonElement>('#demo-sequence-btn')
    const recordDemoButton = root.querySelector<HTMLButtonElement>('#record-demo-btn')
    const exportButton = root.querySelector<HTMLButtonElement>('#export-print-btn')
    const syncButton = root.querySelector<HTMLButtonElement>('#sync-right-btn')
    const maxCirclesButton = root.querySelector<HTMLButtonElement>('#max-extension-circles-btn')
    const hooksButton = root.querySelector<HTMLButtonElement>('#hooks-btn')
    const internalsButton = root.querySelector<HTMLButtonElement>('#internals-btn')
    const backButton = root.querySelector<HTMLAnchorElement>('a.button-link[href="./"]')
    const crankAngleInput = root.querySelector<HTMLInputElement>('#crank-angle-input')
    const crankAngleApplyButton = root.querySelector<HTMLButtonElement>('#crank-angle-apply-btn')
    const rotationSlider = root.querySelector<HTMLInputElement>('#engine-rotation-slider')
    const pistonInput = root.querySelector<HTMLInputElement>('#piston-count-input')
    const outerDiameterInput = root.querySelector<HTMLInputElement>('#print-outer-diameter-input')

    expect(canvas).not.toBeNull()
    expect(startButton).not.toBeNull()
    expect(demoButton).not.toBeNull()
    expect(recordDemoButton).not.toBeNull()
    expect(exportButton).not.toBeNull()
    expect(syncButton).not.toBeNull()
    expect(maxCirclesButton).not.toBeNull()
    expect(hooksButton).not.toBeNull()
    expect(internalsButton).not.toBeNull()
    expect(backButton?.textContent).toContain('Back to mechanisms')
    expect(crankAngleInput).not.toBeNull()
    expect(crankAngleApplyButton).not.toBeNull()
    expect(rotationSlider).not.toBeNull()
    expect(pistonInput).not.toBeNull()
    expect(outerDiameterInput).not.toBeNull()

    app.destroy()
    document.body.removeChild(root)
    vi.restoreAllMocks()
  })
})
