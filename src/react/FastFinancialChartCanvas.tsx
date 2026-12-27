import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { ChartEngine } from '../index'
import { createController } from './controller'
import type {
  ChartSnapshotLite,
  FastFinancialChartProps,
  FastFinancialChartRef,
} from '../types'

type FastFinancialChartCanvasProps = FastFinancialChartProps & {
  onSnapshot?: (snapshot: ChartSnapshotLite) => void
}

// Memoized: the parent re-renders on every snapshot (~8/sec) and those
// commits must not reconcile the canvas subtree. All engine prop updates are
// diffed inside the effect below, so a bailed-out render loses nothing —
// callers just need referentially stable callbacks for the memo to hold.
export const FastFinancialChartCanvas = memo(
  forwardRef<FastFinancialChartRef, FastFinancialChartCanvasProps>(
    function FastFinancialChartCanvas(
      {
        onSnapshot,
        onReady,
        onEvent,
        onViewportChange,
        onDrawingsChange,
        ...props
      },
      ref,
    ) {
      const containerRef = useRef<HTMLDivElement>(null)
      const gridCanvasRef = useRef<HTMLCanvasElement>(null)
      const mainCanvasRef = useRef<HTMLCanvasElement>(null)
      const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
      const uiCanvasRef = useRef<HTMLCanvasElement>(null)
      const indicatorCanvasRef = useRef<HTMLCanvasElement>(null)
      const indicatorUiCanvasRef = useRef<HTMLCanvasElement>(null)
      const indicatorContainerRef = useRef<HTMLDivElement>(null)
      const engineRef = useRef<ChartEngine | null>(null)
      // One controller for the ref and for onReady. It asks for the engine on
      // every call, so one that a host has kept goes on working after React has
      // opened the chart a second time (StrictMode).
      const [controller] = useState(() =>
        createController(() => engineRef.current),
      )

      // Keep the latest callback props in a ref so the engine (constructed once)
      // always delegates to the current closures instead of first-render ones.
      const callbacksRef = useRef({
        onSnapshot,
        onEvent,
        onViewportChange,
        onDrawingsChange,
      })
      callbacksRef.current.onSnapshot = onSnapshot
      callbacksRef.current.onEvent = onEvent
      callbacksRef.current.onViewportChange = onViewportChange
      callbacksRef.current.onDrawingsChange = onDrawingsChange

      useLayoutEffect(() => {
        if (
          !containerRef.current ||
          !gridCanvasRef.current ||
          !mainCanvasRef.current ||
          !overlayCanvasRef.current ||
          !uiCanvasRef.current ||
          !indicatorCanvasRef.current ||
          !indicatorUiCanvasRef.current ||
          !indicatorContainerRef.current
        ) {
          return
        }

        const engine = new ChartEngine({
          elements: {
            container: containerRef.current,
            gridCanvas: gridCanvasRef.current,
            mainCanvas: mainCanvasRef.current,
            overlayCanvas: overlayCanvasRef.current,
            uiCanvas: uiCanvasRef.current,
            indicatorCanvas: indicatorCanvasRef.current,
            indicatorUiCanvas: indicatorUiCanvasRef.current,
            indicatorContainer: indicatorContainerRef.current,
          },
          props,
          callbacks: {
            onSnapshot: (snapshot) =>
              callbacksRef.current.onSnapshot?.(snapshot),
            onEvent: (event) => callbacksRef.current.onEvent?.(event),
            onViewportChange: (viewport) =>
              callbacksRef.current.onViewportChange?.(viewport),
            onDrawingsChange: (drawings, reason) =>
              callbacksRef.current.onDrawingsChange?.(drawings, reason),
          },
        })

        engineRef.current = engine
        onReady?.(controller)

        return () => {
          engine.dispose()
          engineRef.current = null
        }
      }, [])

      const prevPropsRef = useRef(props)
      useEffect(() => {
        const prev = prevPropsRef.current
        // Shallow-compare the rest-spread props to avoid calling updateProps
        // on every render (rest-spread creates a new object reference each time)
        const prevKeys = Object.keys(prev) as Array<keyof typeof prev>
        const nextKeys = Object.keys(props) as Array<keyof typeof props>
        if (
          prevKeys.length !== nextKeys.length ||
          nextKeys.some((key) => props[key] !== prev[key])
        ) {
          prevPropsRef.current = props
          engineRef.current?.updateProps(props)
        }
      })

      useImperativeHandle(ref, () => controller, [controller])

      return (
        <div
          style={{
            position: 'relative',
            height: '100%',
            width: '100%',
            userSelect: 'none',
            overflow: 'hidden',
          }}
          ref={containerRef}
        >
          <canvas
            style={{
              pointerEvents: 'none',
              position: 'absolute',
              left: 0,
              top: 0,
              zIndex: 5,
            }}
            ref={gridCanvasRef}
          />
          <canvas
            style={{ position: 'absolute', left: 0, top: 0, zIndex: 10 }}
            ref={mainCanvasRef}
          />
          <canvas
            style={{
              pointerEvents: 'none',
              position: 'absolute',
              left: 0,
              top: 0,
              zIndex: 20,
            }}
            ref={overlayCanvasRef}
          />
          <canvas
            style={{ position: 'absolute', left: 0, top: 0, zIndex: 30 }}
            ref={uiCanvasRef}
          />

          <div
            data-chart-panes=""
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 15,
              overflow: 'hidden',
            }}
            ref={indicatorContainerRef}
          >
            <canvas
              style={{
                pointerEvents: 'none',
                position: 'absolute',
                left: 0,
                top: 0,
              }}
              ref={indicatorCanvasRef}
            />
            <canvas
              style={{
                pointerEvents: 'none',
                position: 'absolute',
                left: 0,
                top: 0,
              }}
              ref={indicatorUiCanvasRef}
            />
          </div>
        </div>
      )
    },
  ),
)
