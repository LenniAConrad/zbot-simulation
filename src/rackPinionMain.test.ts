import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountRackPinionApp } from './rackPinionMain'

describe('independent rack-and-pinion app', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('uses the radial-engine shell and exposes one rack-and-gear control per hook', () => {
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
        setLineDash: vi.fn(),
      } as unknown as CanvasRenderingContext2D
    })

    const root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountRackPinionApp(root)

    const shell = root.querySelector('.engine-app')
    const canvas = root.querySelector('#engine-canvas')
    const radialLink = root.querySelector<HTMLAnchorElement>('a[href="./radial-engine.html"]')
    const backButton = root.querySelector<HTMLAnchorElement>('a.button-link[href="./"]')
    const autoButton = root.querySelector<HTMLButtonElement>('#rp-auto-btn')
    const syncButton = root.querySelector<HTMLButtonElement>('#rp-sync-right-btn')
    const exportCadButton = root.querySelector<HTMLButtonElement>('#rp-export-cad-btn')
    const cadFitClearanceInput = root.querySelector<HTMLInputElement>('#rp-cad-fit-clearance-input')
    const allOutButton = root.querySelector<HTMLButtonElement>('#rp-all-out-btn')
    const firstHookSlider = root.querySelector<HTMLInputElement>('[data-actuator-index="0"]')
    const secondHookSlider = root.querySelector<HTMLInputElement>('[data-actuator-index="1"]')
    const firstHookValue = root.querySelector<HTMLElement>('[data-actuator-value="0"]')
    const phaseInput = root.querySelector<HTMLInputElement>('#rp-drive-angle-input')
    const phaseButton = root.querySelector<HTMLButtonElement>('#rp-drive-angle-apply-btn')
    const phaseReadout = root.querySelector<HTMLElement>('#rp-readout-angle')
    const totalHooksReadout = root.querySelector<HTMLElement>('#rp-readout-total-hooks')
    const firstRackLabel = root.querySelector<HTMLElement>('label[for="rp-actuator-0"] span')

    expect(shell).not.toBeNull()
    expect(canvas).not.toBeNull()
    expect(radialLink).not.toBeNull()
    expect(backButton?.textContent).toContain('Back to mechanisms')
    expect(root.querySelectorAll('[data-actuator-index]')).toHaveLength(8)
    expect(autoButton?.textContent).toBe('Auto Sequence: ON')
    expect(syncButton?.textContent).toBe('Sync Right: OFF')
    expect(exportCadButton?.textContent).toBe('Generate Production CAD')
    expect(cadFitClearanceInput?.value).toBe('0.25')
    expect(totalHooksReadout?.textContent).toBe('8 / one per rack and gear')
    expect(firstRackLabel?.textContent).toBe('Hook #0')

    if (
      !autoButton ||
      !syncButton ||
      !allOutButton ||
      !firstHookSlider ||
      !secondHookSlider ||
      !firstHookValue ||
      !phaseInput ||
      !phaseButton ||
      !phaseReadout
    ) {
      throw new Error('Missing independent rack-and-pinion controls in test DOM.')
    }

    firstHookSlider.value = '73'
    firstHookSlider.dispatchEvent(new Event('input', { bubbles: true }))
    expect(autoButton.textContent).toBe('Auto Sequence: OFF')
    expect(firstHookValue.textContent).toBe('73%')
    expect(secondHookSlider.value).not.toBe('73')

    syncButton.click()
    expect(syncButton.textContent).toBe('Sync Right: ON')
    expect(autoButton.textContent).toBe('Auto Sequence: OFF')

    allOutButton.click()
    expect(firstHookValue.textContent).toBe('100%')

    phaseInput.value = '90'
    phaseButton.click()
    expect(phaseReadout.textContent).toBe('90.0 deg')

    app.destroy()
    expect(root.innerHTML).toBe('')
  })
})
