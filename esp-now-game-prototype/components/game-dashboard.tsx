"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Slider } from "@/components/ui/slider"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Play, Square, Zap, Usb, Terminal, Monitor, Settings, Grid3X3, RotateCcw } from "lucide-react"

// Tipos para el estado del juego
type GameState = "IDLE" | "RUNNING" | "GAME_OVER"
type NodeStatus = "disconnected" | "connected" | "active" | "pressed"

interface GameNode {
  id: number
  name: string
  status: NodeStatus
  battery: number
}

function addLog(log: string, logs: string[], setLogs: any) {
  setLogs([...logs, log])
}

function renderNodeButton(node: GameNode, simulatePress: any, gameState: string) {
  if (!node) return null
  return (
    <button
      key={node.id}
      onClick={() => simulatePress(node.id)}
      disabled={gameState !== "RUNNING"}
      className={`relative w-full h-full aspect-square group rounded-2xl border-4 transition-all duration-200 flex flex-col items-center justify-center p-2 shadow-xl
        ${
          node.status === "active"
            ? "bg-red-600 border-red-500 shadow-[0_0_40px_rgba(220,38,38,0.6)] scale-105 z-10"
            : node.status === "pressed"
              ? "bg-emerald-900/80 border-emerald-500 scale-95 opacity-90"
              : "bg-slate-900 border-slate-800 hover:border-slate-600 opacity-100"
        }
        `}
    >
      {node.status === "active" && <div className="absolute inset-0 bg-red-500/20 animate-pulse rounded-xl" />}

      <div
        className={`p-3 rounded-full mb-2 transition-colors duration-300 ${node.status === "active" ? "bg-white" : "bg-slate-800"}`}
      >
        <Zap size={28} className={`${node.status === "active" ? "text-red-600 fill-red-600" : "text-slate-600"}`} />
      </div>

      <span
        className={`text-sm font-black uppercase tracking-widest ${node.status === "active" ? "text-white" : "text-slate-500"}`}
      >
        {node.id}
      </span>
    </button>
  )
}

export default function GameDashboard() {
  // Estado del juego
  const [viewMode, setViewMode] = useState<"player" | "admin">("admin")
  const [gameState, setGameState] = useState<GameState>("IDLE")
  const [score, setScore] = useState(0)
  const [gameDuration, setGameDuration] = useState(30)
  const [timeLeft, setTimeLeft] = useState(30)
  const [logs, setLogs] = useState<string[]>([])
  const [isSerialConnected, setIsSerialConnected] = useState(false)
  const portRef = useRef<any>(null)
  const readerRef = useRef<any>(null)
  const encoderRef = useRef<TextEncoder>(new TextEncoder())

  // Simulación de nodos (En el futuro esto vendrá del ESP32 Maestro vía WebSocket)
  const [nodes, setNodes] = useState<GameNode[]>([
    { id: 1, name: "Módulo 1", status: "connected", battery: 100 },
    { id: 2, name: "Módulo 2", status: "connected", battery: 98 },
    { id: 3, name: "Módulo 3", status: "connected", battery: 95 },
    { id: 4, name: "Módulo 4", status: "connected", battery: 92 },
    { id: 5, name: "Módulo 5", status: "connected", battery: 90 },
    { id: 6, name: "Módulo 6", status: "connected", battery: 88 },
    { id: 7, name: "Módulo 7", status: "connected", battery: 85 },
    { id: 8, name: "Módulo 8", status: "connected", battery: 82 },
    { id: 9, name: "Módulo 9", status: "connected", battery: 80 },
  ])

  const activeNodeRef = useRef<number | null>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const nodesRef = useRef(nodes)
  const gameStateRef = useRef(gameState)

  // Mantener las referencias sincronizadas con el estado
  useEffect(() => {
    gameStateRef.current = gameState
  }, [gameState])

  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    if (gameState === "IDLE") {
      setTimeLeft(gameDuration)
    }
  }, [gameDuration, gameState])

  const connectSerial = async () => {
    try {
      if ("serial" in navigator) {
        // @ts-ignore - Web Serial API types might not be available
        const port = await navigator.serial.requestPort()
        await port.open({ baudRate: 115200 })

        portRef.current = port
        setIsSerialConnected(true)
        addLog("Conexión USB establecida", logs, setLogs)

        // Iniciar lectura del puerto
        readSerialLoop()
      } else {
        alert("Navegador no soportado.")
      }
    } catch (err: any) {
      if (String(err).includes("permissions policy")) {
        alert("⚠️ BLOQUEO DE SEGURIDAD: Ejecuta este código en Localhost.")
      }
      console.error(err)
    }
  }

  const readSerialLoop = async () => {
    const port = portRef.current
    const textDecoder = new TextDecoderStream()
    const readableStreamClosed = port.readable.pipeTo(textDecoder.writable)
    const reader = textDecoder.readable.getReader()
    readerRef.current = reader
    let buffer = ""
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) {
          reader.releaseLock()
          break
        }
        if (value) {
          buffer += value
          const lines = buffer.split("\n")
          buffer = lines.pop() || ""
          for (const line of lines) processSerialLine(line.trim())
        }
      }
    } catch (error) {
      console.error(error)
    }
  }

  const processSerialLine = (line: string) => {
    if (line.startsWith("PRESSED:")) {
      const id = Number.parseInt(line.split(":")[1])
      if (!isNaN(id)) handlePhysicalButtonPress(id)
    } else if (line.startsWith("[DEBUG")) {
      addLog(line, logs, setLogs)
    }
  }

  const sendSerialCommand = async (cmd: string) => {
    if (portRef.current && portRef.current.writable) {
      try {
        const writer = portRef.current.writable.getWriter()
        await writer.write(encoderRef.current.encode(cmd + "\n"))
        writer.releaseLock()
      } catch (e) {
        console.error(e)
      }
    }
  }

  const handlePhysicalButtonPress = (id: number) => {
    if (gameStateRef.current !== "RUNNING") return
    if (activeNodeRef.current !== null && id !== activeNodeRef.current) {
      addLog(`[FALLO] Esperaba ${activeNodeRef.current}, recibí ${id}`, logs, setLogs)
      return
    }
    setScore((s) => s + 1)
    addLog(`[ACIERTO] Nodo ${id}`, logs, setLogs)
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, status: "pressed" } : n)))
    setTimeout(() => activateNextNode(id), 200)
  }

  const activateNextNode = (lastNodeId?: number) => {
    const currentNodes = nodesRef.current
    let nextId
    do {
      nextId = Math.floor(Math.random() * currentNodes.length) + 1
    } while (currentNodes.length > 1 && nextId === lastNodeId)

    activeNodeRef.current = nextId
    setNodes((prev) => prev.map((n) => ({ ...n, status: n.id === nextId ? "active" : "connected" })))

    if (portRef.current) sendSerialCommand(`ACTIVATE:${nextId}`)
    else if (!isSerialConnected) console.log(`SIMULACION: ACTIVATE:${nextId}`)
  }

  const startGame = () => {
    setGameState("RUNNING")
    setScore(0)
    setTimeLeft(gameDuration)
    activateNextNode()
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          endGame()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const endGame = () => {
    setGameState("GAME_OVER")
    if (timerRef.current) clearInterval(timerRef.current)
    setNodes((prev) => prev.map((n) => ({ ...n, status: "connected" })))
    activeNodeRef.current = null
  }

  const simulateButtonPress = (id: number) => {
    if (gameStateRef.current !== "RUNNING") return
    if (activeNodeRef.current !== null && id !== activeNodeRef.current) return
    setScore((s) => s + 1)
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, status: "pressed" } : n)))
    setTimeout(() => activateNextNode(id), 200)
  }

  return (
    <div className="h-screen bg-slate-950 text-slate-200 overflow-hidden flex flex-col relative font-sans">
      {/* HEADER COMPACTO */}
      <header className="h-14 border-b border-slate-800 flex items-center justify-between px-6 bg-slate-900/50 backdrop-blur z-20 shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-orange-600 p-1.5 rounded-lg">
            <Zap className="text-white fill-white" size={18} />
          </div>
          <h1 className="font-black text-xl tracking-tight text-slate-100 uppercase">
            {viewMode === "player" ? "PANTALLA DE JUEGO" : "PANEL DE CONTROL"}
          </h1>
        </div>

        <div className="flex items-center gap-4">
          {/* Botón de cambio de modo */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewMode(viewMode === "admin" ? "player" : "admin")}
            className="gap-2 text-slate-400 hover:text-white hover:bg-slate-800"
          >
            {viewMode === "admin" ? <Monitor className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
            {viewMode === "admin" ? "VISTA JUGADOR" : "VISTA ADMIN"}
          </Button>

          {(viewMode === "admin" || !isSerialConnected) &&
            (!isSerialConnected ? (
              <Button
                onClick={connectSerial}
                variant="outline"
                size="sm"
                className="h-8 border-orange-500/30 text-orange-400 hover:bg-orange-500/10 bg-transparent"
              >
                <Usb size={14} className="mr-2" /> Conectar USB
              </Button>
            ) : (
              <Badge variant="outline" className="bg-emerald-950/30 text-emerald-400 border-emerald-500/30 px-3 py-1">
                <Usb size={12} className="mr-1" /> Conectado
              </Badge>
            ))}
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {/* --- VISTA JUGADOR (SCOREBOARD) --- */}
        {viewMode === "player" && (
          <div className="h-full flex flex-col items-center justify-center p-8 animate-in fade-in zoom-in duration-300">
            {/* Usamos un Grid unificado para garantizar alineación perfecta entre Tiempo, Puntaje y Botón */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-5xl place-items-center">
              {/* TIEMPO GIGANTE */}
              <Card className="w-full bg-slate-900/50 border-slate-800 shadow-2xl backdrop-blur-sm">
                <CardContent className="p-8 md:p-12 flex flex-col items-center justify-center aspect-video">
                  <span className="text-slate-400 text-2xl md:text-3xl uppercase tracking-widest font-bold mb-4">
                    Tiempo
                  </span>
                  <div
                    className={`text-8xl md:text-[10rem] leading-none font-black tabular-nums tracking-tighter ${timeLeft <= 10 && timeLeft > 0 ? "text-red-500 animate-pulse" : "text-slate-100"}`}
                  >
                    {timeLeft}
                  </div>
                </CardContent>
              </Card>

              {/* PUNTAJE GIGANTE */}
              <Card className="w-full bg-slate-900/50 border-slate-800 shadow-2xl backdrop-blur-sm">
                <CardContent className="p-8 md:p-12 flex flex-col items-center justify-center aspect-video">
                  <span className="text-slate-400 text-2xl md:text-3xl uppercase tracking-widest font-bold mb-4">
                    Puntaje
                  </span>
                  <div className="text-8xl md:text-[10rem] leading-none font-black text-orange-500 tabular-nums tracking-tighter drop-shadow-[0_0_40px_rgba(249,115,22,0.4)]">
                    {score}
                  </div>
                </CardContent>
              </Card>

              {/* BOTON INICIO GIGANTE - Colocado en la fila inferior abarcando las dos columnas */}
              <div className="col-span-1 md:col-span-2 flex justify-center w-full mt-8 md:mt-12">
                <div className="relative">
                  {!isSerialConnected && (
                    <div className="absolute -top-12 left-0 right-0 text-center">
                      <span className="text-red-400 font-bold bg-red-950/80 px-4 py-1 rounded-full border border-red-900 text-sm animate-pulse">
                        ⚠ USB Desconectado - Ve al modo Admin
                      </span>
                    </div>
                  )}

                  {gameState === "IDLE" || gameState === "GAME_OVER" ? (
                    <Button
                      onClick={startGame}
                      disabled={!isSerialConnected}
                      className="h-24 md:h-32 px-12 md:px-20 text-3xl md:text-5xl font-black bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white shadow-[0_0_50px_rgba(34,197,94,0.5)] border-0 rounded-3xl transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                      <Play className="w-8 h-8 md:w-12 md:h-12 mr-4 md:mr-6 fill-current" />
                      INICIAR PARTIDA
                    </Button>
                  ) : (
                    <Button
                      onClick={endGame}
                      variant="destructive"
                      className="h-24 md:h-32 px-12 md:px-20 text-3xl md:text-5xl font-black bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-400 hover:to-rose-500 text-white shadow-[0_0_50px_rgba(239,68,68,0.5)] border-0 rounded-3xl transition-transform active:scale-95"
                    >
                      <Square className="w-8 h-8 md:w-12 md:h-12 mr-4 md:mr-6 fill-current" />
                      DETENER
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- VISTA ADMIN (CONTROLES TÉCNICOS) --- */}
        {viewMode === "admin" && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-3 gap-0 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {/* COLUMNA IZQUIERDA (2/3): MATRIZ DE BOTONES */}
            <div className="lg:col-span-2 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 to-slate-950 p-6 border-r border-slate-800/50 flex flex-col overflow-auto">
              <div className="flex items-center gap-2 mb-4 text-slate-500">
                <Grid3X3 className="w-5 h-5" />
                <span className="text-sm font-bold uppercase tracking-widest">Monitor de Matriz (9 Nodos)</span>
              </div>

              <div className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
                {[0, 1, 2].map((groupIndex) => (
                  <div
                    key={groupIndex}
                    className="flex flex-col relative bg-slate-900/40 rounded-lg border border-slate-800 p-2"
                  >
                    {/* Etiqueta Grupo */}
                    <div className="absolute -top-2 left-3 px-1.5 py-0.5 bg-slate-950 text-[9px] font-bold text-slate-600 border border-slate-800 rounded">
                      GRUPO {groupIndex + 1}
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-2">
                      {nodes.slice(groupIndex * 3, groupIndex * 3 + 2).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => simulateButtonPress(n.id)}
                          disabled={gameState !== "RUNNING"}
                          className={`relative h-16 group rounded-lg border-2 transition-all duration-200 flex items-center justify-center gap-2 shadow-lg
                              ${
                                n.status === "active"
                                  ? "bg-red-600 border-red-500 shadow-[0_0_20px_rgba(220,38,38,0.6)] scale-105"
                                  : n.status === "pressed"
                                    ? "bg-emerald-900/80 border-emerald-500 scale-95 opacity-90"
                                    : "bg-slate-900 border-slate-800 hover:border-slate-600"
                              }
                            `}
                        >
                          {n.status === "active" && (
                            <div className="absolute inset-0 bg-red-500/20 animate-pulse rounded-lg" />
                          )}

                          <div
                            className={`p-1.5 rounded-full transition-colors duration-300 ${n.status === "active" ? "bg-white" : "bg-slate-800"}`}
                          >
                            <Zap
                              size={16}
                              className={`${n.status === "active" ? "text-red-600 fill-red-600" : "text-slate-600"}`}
                            />
                          </div>

                          <span
                            className={`text-xs font-black uppercase tracking-wider ${n.status === "active" ? "text-white" : "text-slate-500"}`}
                          >
                            {n.id}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="w-1/2 mx-auto">
                      {(() => {
                        const n = nodes[groupIndex * 3 + 2]
                        return (
                          <button
                            key={n.id}
                            onClick={() => simulateButtonPress(n.id)}
                            disabled={gameState !== "RUNNING"}
                            className={`relative w-full h-14 group rounded-lg border-2 transition-all duration-200 flex items-center justify-center gap-2 shadow-lg
                              ${
                                n.status === "active"
                                  ? "bg-red-600 border-red-500 shadow-[0_0_20px_rgba(220,38,38,0.6)] scale-105"
                                  : n.status === "pressed"
                                    ? "bg-emerald-900/80 border-emerald-500 scale-95 opacity-90"
                                    : "bg-slate-900 border-slate-800 hover:border-slate-600"
                              }
                            `}
                          >
                            {n.status === "active" && (
                              <div className="absolute inset-0 bg-red-500/20 animate-pulse rounded-lg" />
                            )}

                            <div
                              className={`p-1.5 rounded-full transition-colors duration-300 ${n.status === "active" ? "bg-white" : "bg-slate-800"}`}
                            >
                              <Zap
                                size={16}
                                className={`${n.status === "active" ? "text-red-600 fill-red-600" : "text-slate-600"}`}
                              />
                            </div>

                            <span
                              className={`text-xs font-black uppercase tracking-wider ${n.status === "active" ? "text-white" : "text-slate-500"}`}
                            >
                              {n.id}
                            </span>
                          </button>
                        )
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* COLUMNA DERECHA (1/3): CONTROLES Y LOGS */}
            <div className="bg-slate-950 flex flex-col border-l border-slate-800">
              {/* Panel Superior: Configuración */}
              <div className="p-6 border-b border-slate-800 bg-slate-900/20">
                <div className="flex items-center gap-2 mb-6 text-orange-500">
                  <Settings className="w-5 h-5" />
                  <h3 className="font-bold text-lg uppercase tracking-wide">Configuración</h3>
                </div>

                <div className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm font-medium text-slate-300">
                      <span>Duración Partida</span>
                      <span className="text-orange-400 bg-orange-950/30 px-2 py-0.5 rounded border border-orange-500/20 font-mono">
                        {gameDuration}s
                      </span>
                    </div>
                    <Slider
                      disabled={gameState === "RUNNING"}
                      value={[gameDuration]}
                      onValueChange={(v) => setGameDuration(v[0])}
                      min={10}
                      max={120}
                      step={5}
                      className="[&_.bg-primary]:bg-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="bg-slate-900 rounded p-3 border border-slate-800">
                      <span className="block text-[10px] text-slate-500 uppercase font-bold mb-1">Estado Juego</span>
                      <span className={`font-bold ${gameState === "RUNNING" ? "text-green-400" : "text-slate-400"}`}>
                        {gameState === "RUNNING" ? "EN CURSO" : "DETENIDO"}
                      </span>
                    </div>
                    <div className="bg-slate-900 rounded p-3 border border-slate-800">
                      <span className="block text-[10px] text-slate-500 uppercase font-bold mb-1">Nodos</span>
                      <span className="font-bold text-blue-400">9 ACTIVOS</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel Inferior: Logs (Ocupa el resto) */}
              <div className="flex-1 flex flex-col min-h-0 bg-black/40">
                <div className="p-3 border-b border-slate-800/50 bg-slate-900/50 flex justify-between items-center">
                  <div className="flex items-center gap-2 text-slate-400">
                    <Terminal className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider">Logs del Sistema</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-slate-500 hover:text-slate-300"
                    onClick={() => setLogs([])}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </Button>
                </div>

                <ScrollArea className="flex-1 p-4 font-mono text-xs text-slate-300">
                  {logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-slate-700 italic gap-2">
                      <Terminal className="w-8 h-8 opacity-20" />
                      <span>Esperando eventos...</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {logs.map((log, i) => (
                        <div
                          key={i}
                          className="break-all border-l-2 pl-2 py-0.5 border-slate-800 hover:bg-slate-900/20 transition-colors"
                        >
                          <span className="text-slate-600 mr-2">[{new Date().toLocaleTimeString()}]</span>
                          <span
                            className={
                              log.includes("[FALLO]")
                                ? "text-red-400 font-bold"
                                : log.includes("[ACIERTO]")
                                  ? "text-green-400 font-bold"
                                  : log.includes("[DEBUG")
                                    ? "text-blue-400"
                                    : "text-slate-300"
                            }
                          >
                            {log}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
