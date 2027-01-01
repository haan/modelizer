import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AnnotationLayer from '../AnnotationLayer.jsx'

vi.mock('@xyflow/react', () => ({
  useViewport: () => ({ x: 0, y: 0, zoom: 1 }),
}))

afterEach(() => {
  cleanup()
})

const baseProps = {
  annotations: {
    conceptual: {
      items: [
        {
          id: 'text-1',
          kind: 'text',
          x: 120,
          y: 80,
          text: 'Existing annotation',
          color: '#1e293b',
          fontSize: 14,
        },
      ],
    },
  },
  activeView: 'conceptual',
  activeTool: 'text',
  penSettings: { color: '#ef4444', thickness: 2 },
  markerSettings: { color: '#facc15', thickness: 12, opacity: 0.35 },
  eraserSettings: { size: 20, mode: 'whole' },
  currentStroke: null,
  pendingText: null,
  isTemporaryPanMode: false,
  selectedTextId: null,
  editingTextId: null,
  onPointerDown: vi.fn(),
  onPointerMove: vi.fn(),
  onPointerUp: vi.fn(),
  onCommitText: vi.fn(),
  onCommitTextEdit: vi.fn(),
  onTextPointerDown: vi.fn(),
  onTextDoubleClick: vi.fn(),
}

function renderLayer(props = {}) {
  return render(<AnnotationLayer {...baseProps} {...props} />)
}

describe('AnnotationLayer', () => {
  it('selects existing text without opening the editor when clicked with the text tool', () => {
    const onPointerDown = vi.fn()
    const onTextPointerDown = vi.fn()
    const { container } = renderLayer({ onPointerDown, onTextPointerDown })

    const hitTarget = container.querySelector('[data-annotation-hit-target="true"]')

    fireEvent.pointerDown(hitTarget, { button: 0, pointerId: 1 })

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(onPointerDown).not.toHaveBeenCalled()
    expect(onTextPointerDown).toHaveBeenCalledWith('text-1', expect.any(Object))
  })

  it('shows a selection outline for selected text', () => {
    const { container } = renderLayer({ selectedTextId: 'text-1' })

    expect(container.querySelector('[data-annotation-selection="true"]')).toBeInTheDocument()
  })

  it('requests editing when selected text is double clicked', () => {
    const onTextDoubleClick = vi.fn()
    const { container } = renderLayer({ selectedTextId: 'text-1', onTextDoubleClick })

    const hitTarget = container.querySelector('[data-annotation-hit-target="true"]')

    fireEvent.doubleClick(hitTarget)

    expect(onTextDoubleClick).toHaveBeenCalledWith('text-1', expect.any(Object))
  })

  it('commits active text editing and opens another text item on double click', () => {
    const onCommitTextEdit = vi.fn()
    const onTextDoubleClick = vi.fn()
    const { container } = renderLayer({
      annotations: {
        conceptual: {
          items: [
            ...baseProps.annotations.conceptual.items,
            {
              id: 'text-2',
              kind: 'text',
              x: 220,
              y: 120,
              text: 'Second annotation',
              color: '#1e293b',
              fontSize: 14,
            },
          ],
        },
      },
      selectedTextId: 'text-1',
      editingTextId: 'text-1',
      onCommitTextEdit,
      onTextDoubleClick,
    })

    const editor = screen.getByRole('textbox')
    const secondHitTarget = container.querySelector(
      '[data-annotation-text-id="text-2"] [data-annotation-hit-target="true"]',
    )

    fireEvent.change(editor, { target: { value: 'Edited first annotation' } })
    fireEvent.doubleClick(secondHitTarget)

    expect(onCommitTextEdit).toHaveBeenCalledWith('text-1', 'Edited first annotation')
    expect(onTextDoubleClick).toHaveBeenCalledWith('text-2', expect.any(Object))
  })

  it('opens an editor for editing text and commits changes on blur', () => {
    const onCommitTextEdit = vi.fn()
    renderLayer({ selectedTextId: 'text-1', editingTextId: 'text-1', onCommitTextEdit })

    const editor = screen.getByRole('textbox')
    expect(editor).toHaveValue('Existing annotation')

    fireEvent.change(editor, { target: { value: 'Updated annotation' } })
    fireEvent.blur(editor)

    expect(onCommitTextEdit).toHaveBeenCalledWith('text-1', 'Updated annotation')
  })

  it('keeps text editing active when interacting with the textarea by mouse', () => {
    const onPointerDown = vi.fn()
    const onPointerMove = vi.fn()
    const onPointerUp = vi.fn()
    const onCommitTextEdit = vi.fn()
    renderLayer({
      selectedTextId: 'text-1',
      editingTextId: 'text-1',
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onCommitTextEdit,
    })

    const editor = screen.getByRole('textbox')
    expect(editor).toHaveFocus()

    fireEvent.pointerDown(editor)
    fireEvent.pointerMove(editor)
    fireEvent.pointerUp(editor)
    fireEvent.mouseDown(editor)
    fireEvent.click(editor)
    fireEvent.doubleClick(editor)

    expect(editor).toHaveFocus()
    expect(onCommitTextEdit).not.toHaveBeenCalled()
    expect(onPointerDown).not.toHaveBeenCalled()
    expect(onPointerMove).not.toHaveBeenCalled()
    expect(onPointerUp).not.toHaveBeenCalled()
  })

  it('commits active text edits when clicking outside the textarea', () => {
    const onPointerDown = vi.fn()
    const onCommitTextEdit = vi.fn()
    const { container } = renderLayer({
      selectedTextId: 'text-1',
      editingTextId: 'text-1',
      onPointerDown,
      onCommitTextEdit,
    })

    const editor = screen.getByRole('textbox')
    const overlay = container.querySelector('.react-flow__annotation-layer')

    fireEvent.change(editor, { target: { value: 'Committed from outside click' } })
    fireEvent.pointerDown(overlay, { button: 0, pointerId: 1 })

    expect(onCommitTextEdit).toHaveBeenCalledWith('text-1', 'Committed from outside click')
    expect(onPointerDown).not.toHaveBeenCalled()
  })

  it('commits new text from a pending text editor', () => {
    const onCommitText = vi.fn()
    renderLayer({
      pendingText: { x: 40, y: 50, color: '#ef4444', fontSize: 16 },
      onCommitText,
    })

    const editor = screen.getByRole('textbox')
    fireEvent.change(editor, { target: { value: 'New annotation' } })
    fireEvent.blur(editor)

    expect(onCommitText).toHaveBeenCalledWith('New annotation')
  })


  it('forwards wheels over selectable text to its own canvas with modifiers intact', () => {
    const {container}=renderLayer({activeTool:'select'});
    container.classList.add('react-flow');
    const renderer=document.createElement('div');renderer.className='react-flow__renderer';container.appendChild(renderer);
    const onWheel=vi.fn();renderer.addEventListener('wheel',onWheel);
    const hit=container.querySelector('[data-annotation-hit-target]');
    fireEvent.wheel(hit,{clientX:130,clientY:90,deltaY:120,deltaX:5,ctrlKey:true});
    expect(onWheel).toHaveBeenCalledTimes(1);
    expect(onWheel.mock.calls[0][0]).toMatchObject({deltaY:120,deltaX:5,ctrlKey:true,clientX:130,clientY:90,__annotationWheelForwarded:true});
    const forwarded=new WheelEvent('wheel',{bubbles:true,deltaY:120});
    Object.defineProperty(forwarded,'__annotationWheelForwarded',{value:true});
    hit.dispatchEvent(forwarded);
    expect(onWheel).toHaveBeenCalledTimes(1);
  });

  it('shows a pan cursor while temporary pan mode is active', () => {
    const { container } = renderLayer({ isTemporaryPanMode: true })

    expect(container.querySelector('.react-flow__annotation-layer')).toHaveStyle({
      cursor: 'grab',
    })
  })
})

describe('annotation selection and laser rendering', () => {
  it('renders wrapped text boxes and interactive width handles in the selection tool', () => {
    const onItemPointerDown = vi.fn()
    const item = { ...baseProps.annotations.conceptual.items[0], text: 'A long explanation of the association', width: 90, padding: 6, background: '#ffffff', border: true }
    const { container } = renderLayer({ activeTool: 'select', annotations: { conceptual: { items: [item] } }, selectedId: item.id, onItemPointerDown })
    expect(container.querySelectorAll('tspan').length).toBeGreaterThan(1)
    expect(container.querySelector('rect[fill="#ffffff"]')).toHaveAttribute('width', '90')
    const handle = container.querySelector('[data-resize-handle="e"]')
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1 })
    expect(onItemPointerDown).toHaveBeenCalledWith(item.id, expect.anything(), 'e')
    expect(container.querySelector('[data-resize-handle="se"]')).not.toBeInTheDocument()
  })
  it('captures gestures, does not finish on leaving, and cancels on pointer cancellation', () => {
    const onPointerUp = vi.fn(), onPointerCancel = vi.fn()
    const { container } = renderLayer({ activeTool: 'pen', onPointerUp, onPointerCancel })
    const layer = container.querySelector('.react-flow__annotation-layer')
    layer.setPointerCapture = vi.fn()
    fireEvent.pointerDown(layer, { button: 0, pointerId: 7 })
    expect(layer.setPointerCapture).toHaveBeenCalledWith(7)
    fireEvent.pointerLeave(layer, { pointerId: 7 })
    expect(onPointerUp).not.toHaveBeenCalled()
    fireEvent.pointerCancel(layer, { pointerId: 7 })
    expect(onPointerCancel).toHaveBeenCalledTimes(1)
  })
  it('fades the laser trail and removes it when switching tools', async () => {
    vi.useFakeTimers()
    try {
      const { container, rerender } = renderLayer({ activeTool: 'laser' })
      const laser = container.querySelector('[data-laser-surface]')
      fireEvent.pointerDown(laser, { button: 0, buttons: 1, clientX: 10, clientY: 10, pointerId: 1 })
      await act(async () => vi.advanceTimersByTime(100))
      fireEvent.pointerMove(laser, { buttons: 1, clientX: 50, clientY: 50, pointerId: 1 })
      fireEvent.pointerUp(laser, { clientX: 50, clientY: 50, pointerId: 1 })
      expect(laser.querySelector('[data-laser-trail]')).toBeInTheDocument()
      expect(laser.querySelectorAll('circle')).toHaveLength(2)
      const stops = laser.querySelectorAll('linearGradient stop')
      expect(Number(stops[0].getAttribute('stop-opacity'))).toBeLessThan(Number(stops[1].getAttribute('stop-opacity')))
      await act(async () => vi.advanceTimersByTime(700))
      expect(laser.querySelector('[data-laser-trail]')).not.toBeInTheDocument()
      rerender(<AnnotationLayer {...baseProps} activeTool="pointer" />)
      expect(container.querySelector('[data-laser-surface]')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

it.each([
  { id: 'shape', kind: 'shape', shape: 'rectangle', x1: 0, y1: 0, x2: 100, y2: 60, color: '#000000', thickness: 2 },
  { id: 'stroke', kind: 'stroke', tool: 'pen', points: [{ x: 0, y: 0 }, { x: 100, y: 60 }], color: '#000000', thickness: 2, opacity: 1 },
])('forwards wheel events over a selectable $kind', (item) => {
  const { container } = renderLayer({
    activeTool: 'select', selectedId: item.id,
    annotations: { conceptual: { items: [item] } },
  })
  container.classList.add('react-flow')
  const renderer = document.createElement('div')
  renderer.className = 'react-flow__renderer'
  container.appendChild(renderer)
  const onWheel = vi.fn()
  renderer.addEventListener('wheel', onWheel)
  const hit = container.querySelector('[role="button"] [pointer-events="stroke"]')
  expect(hit).not.toBeNull()
  fireEvent.wheel(hit, { deltaY: -120 })
  expect(onWheel).toHaveBeenCalledOnce()
})

it('preserves wheel scrolling inside the annotation text editor', () => {
  const { container } = renderLayer({ activeTool: 'text', editingTextId: 'text-1' })
  container.classList.add('react-flow')
  const renderer = document.createElement('div')
  renderer.className = 'react-flow__renderer'
  container.appendChild(renderer)
  const onWheel = vi.fn()
  renderer.addEventListener('wheel', onWheel)
  fireEvent.wheel(screen.getByRole('textbox'), { deltaY: 120 })
  expect(onWheel).not.toHaveBeenCalled()
})
