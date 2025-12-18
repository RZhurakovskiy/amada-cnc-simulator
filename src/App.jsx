import { defaultKeymap } from '@codemirror/commands'
import {
	HighlightStyle,
	StreamLanguage,
	syntaxHighlighting,
} from '@codemirror/language'
import { Compartment, EditorState } from '@codemirror/state'
import {
	EditorView,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import {
	AlertTriangle,
	BarChart3,
	Calendar,
	CheckCircle,
	ChevronDown,
	Circle,
	Clock,
	Code,
	Download,
	Eye,
	FileText,
	Grid3X3,
	Info,
	Maximize2,
	Minimize2,
	Pause,
	Percent,
	Play,
	RotateCcw,
	Ruler,
	Settings,
	Wrench,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import Templates from './templates.js'
import Tools from './tools.js'
const gcodeConfig = {
	token: stream => {
		if (stream.match(/^[GM]\d+/)) return 'keyword'
		if (stream.match(/^T\d+/)) return 'tool'
		if (stream.match(/^[XYZDIJFRO]/)) {
			stream.match(/[\d.\-+eE]+/)
			return 'number'
		}
		if (stream.match(/^\s*\(.+\)/)) return 'comment'
		if (stream.match(/^[O]/)) return 'def'
		stream.next()
		return null
	},
}

const gcodeHighlight = HighlightStyle.define([
	{ tag: tags.keyword, color: '#d73a49', fontWeight: 'bold' },
	{ tag: tags.number, color: '#005cc5' },
	{ tag: tags.comment, color: '#6a737d', fontStyle: 'italic' },
	{ tag: tags.definition, color: '#22863a', fontWeight: 'bold' },
	{ tag: tags.variableName, color: '#b11a99', fontWeight: 'bold' },
])

const App = () => {
	const canvasRef = useRef(null)
	const editorRef = useRef(null)
	const viewRef = useRef(null)
	const [code, setCode] = useState(`G90
T01
G00 X50.0 Y50.0
G81 X50.0 Y50.0
G81 X100.0 Y50.0
T02
G81 X150.0 Y50.0 D12.0
G81 X200.0 Y50.0 D12.0
G00 X0.0 Y0.0
M30`)
	const [isRunning, setIsRunning] = useState(false)
	const [currentLine, setCurrentLine] = useState(-1)
	const [simulationSpeed, setSimulationSpeed] = useState(500)
	const [materialSize, setMaterialSize] = useState({ width: 600, height: 300 })
	const [holes, setHoles] = useState([])
	const [currentPosition, setCurrentPosition] = useState({ x: 0, y: 0 })
	const [showTemplates, setShowTemplates] = useState(false)
	const [errors, setErrors] = useState([])
	const [showDebugPanel, setShowDebugPanel] = useState(false)
	const [debugLog, setDebugLog] = useState([])
	const [toolOutOfBounds, setToolOutOfBounds] = useState(false)
	const [report, setReport] = useState(null)
	const [usedTools, setUsedTools] = useState(new Set())

	const [toolLibrary] = useState(Tools)

	const isRunningRef = useRef(false)
	const operationsRef = useRef([])
	const startTimeRef = useRef(null)
	const totalMoveDistanceRef = useRef(0)
	const drillTimeRef = useRef(0)
	const currentToolRef = useRef(1)
	const readOnlyCompartment = useMemo(() => new Compartment(), [])

	const applyTemplate = templateKey => {
		const template = Templates[templateKey]
		if (template) {
			const { gcode, width, height } = template.generate()
			setCode(gcode)
			setMaterialSize({ width, height })
			resetSimulation()
		}
	}

	const parseGCode = gcode => {
		const lines = gcode.split('\n')
		const operations = []
		const errors = []
		let currentMode = 'absolute'
		let currentCommand = null
		let currentX = 0
		let currentY = 0
		let currentTool = 1

		for (let i = 0; i < lines.length; i++) {
			const originalLine = lines[i]
			const lineNum = i
			let line = originalLine.trim()
			if (line === '') continue
			line = line.replace(/\([^)]*\)/g, '').trim()
			if (line === '' || line === '%') continue

			const upperLine = line.toUpperCase()

			if (upperLine.includes('G90')) {
				currentMode = 'absolute'
				continue
			}
			if (upperLine.includes('G91')) {
				currentMode = 'relative'
				continue
			}

			const toolMatch = upperLine.match(/T(\d+)/)
			if (toolMatch) {
				const toolNumber = parseInt(toolMatch[1], 10)
				if (!toolLibrary[toolNumber]) {
					errors.push({
						line: lineNum,
						message: `Инструмент T${toolNumber} не найден в библиотеке`,
					})
				}
				currentTool = toolNumber
				operations.push({
					type: 'tool_change',
					toolNumber,
					line: lineNum,
				})
				continue
			}

			const commandMatch = upperLine.match(/G(\d+)/)
			if (commandMatch) currentCommand = `G${commandMatch[1]}`
			const commandToUse = commandMatch ? `G${commandMatch[1]}` : currentCommand

			if (!commandToUse || (commandToUse !== 'G00' && commandToUse !== 'G81'))
				continue

			const xMatch = upperLine.match(/X([\d.\-+eE]+)/)
			const yMatch = upperLine.match(/Y([\d.\-+eE]+)/)
			const dMatch = upperLine.match(/D([\d.\-+eE]+)/)

			let x = xMatch ? parseFloat(xMatch[1]) : null
			let y = yMatch ? parseFloat(yMatch[1]) : null
			const toolInfo = toolLibrary[currentTool] || { diameter: 8 }
			const d = dMatch ? parseFloat(dMatch[1]) : toolInfo.diameter

			if (currentMode === 'relative') {
				x = x !== null ? currentX + x : currentX
				y = y !== null ? currentY + y : currentY
			} else {
				if (x === null) x = currentX
				if (y === null) y = currentY
			}

			if (commandToUse === 'G81' && (x === null || y === null)) {
				errors.push({
					line: lineNum,
					message: 'G81 requires both X and Y coordinates',
				})
				continue
			}

			if (x !== null) currentX = x
			if (y !== null) currentY = y

			if (commandToUse === 'G00') {
				operations.push({
					type: 'move',
					x: currentX,
					y: currentY,
					tool: currentTool,
					line: lineNum,
				})
			} else if (commandToUse === 'G81') {
				operations.push({
					type: 'drill',
					x: currentX,
					y: currentY,
					diameter: d,
					tool: currentTool,
					line: lineNum,
				})
			}
		}
		operations.push({ type: 'end', line: lines.length - 1 })
		return { operations, errors }
	}

	const extractUsedToolsFromCode = useCallback(gcode => {
		const toolNumbers = new Set()
		const lines = gcode.split('\n')
		let currentTool = 1

		for (const line of lines) {
			const trimmedLine = line.trim()
			if (trimmedLine === '') continue
			const cleanLine = trimmedLine.replace(/\([^)]*\)/g, '').trim()
			if (cleanLine === '' || cleanLine === '%') continue

			const upperLine = cleanLine.toUpperCase()
			const toolMatch = upperLine.match(/T(\d+)/)
			if (toolMatch) {
				currentTool = parseInt(toolMatch[1], 10)
			}

			if (upperLine.includes('G81') || upperLine.includes('G00')) {
				toolNumbers.add(currentTool)
			}
		}
		return toolNumbers
	}, [])

	const drawSimulation = useCallback(() => {
		const canvas = canvasRef.current
		if (!canvas) return

		const safeWidth = materialSize.width > 0 ? materialSize.width : 600
		const safeHeight = materialSize.height > 0 ? materialSize.height : 300
		const ctx = canvas.getContext('2d')
		const scaleX = canvas.width / safeWidth
		const scaleY = canvas.height / safeHeight
		const scale = Math.min(scaleX, scaleY)

		ctx.fillStyle = '#ffffff'
		ctx.fillRect(0, 0, canvas.width, canvas.height)

		ctx.strokeStyle = '#718896'
		ctx.lineWidth = 2
		ctx.strokeRect(0, 0, safeWidth * scale, safeHeight * scale)

		holes.forEach(hole => {
			const toolInfo = toolLibrary[hole.tool] || { diameter: hole.diameter }
			const isRound = toolInfo.category === 'Круглые'
			const x = hole.x * scale
			const y = hole.y * scale

			ctx.fillStyle = '#2D2D2D'

			if (isRound) {
				const radius = (hole.diameter / 2) * scale
				ctx.beginPath()
				ctx.arc(x, y, radius, 0, 2 * Math.PI)
				ctx.fill()
				ctx.strokeStyle = '#ffffff'
				ctx.lineWidth = 1
				ctx.beginPath()
				ctx.moveTo(x - radius, y)
				ctx.lineTo(x + radius, y)
				ctx.moveTo(x, y - radius)
				ctx.lineTo(x, y + radius)
				ctx.stroke()
			} else {
				const w = (toolInfo.width || hole.diameter) * scale
				const h = (toolInfo.height || hole.diameter) * scale
				ctx.fillRect(x - w / 2, y - h / 2, w, h)
				ctx.strokeStyle = '#ffffff'
				ctx.lineWidth = 1
				ctx.strokeRect(x - w / 2, y - h / 2, w, h)
			}
		})

		if (currentPosition.x >= 0 && currentPosition.y >= 0) {
			const x = currentPosition.x * scale
			const y = currentPosition.y * scale
			const currentToolInfo = toolLibrary[currentToolRef.current] || {
				diameter: 8,
			}
			const isRound = currentToolInfo.category === 'Круглые'

			let isOutOfBounds = false
			if (isRound) {
				const toolRadius = (currentToolInfo.diameter * scale) / 2
				isOutOfBounds =
					currentPosition.x - currentToolInfo.diameter / 2 < 0 ||
					currentPosition.x + currentToolInfo.diameter / 2 > safeWidth ||
					currentPosition.y - currentToolInfo.diameter / 2 < 0 ||
					currentPosition.y + currentToolInfo.diameter / 2 > safeHeight

				ctx.fillStyle = isOutOfBounds
					? 'rgba(220, 53, 69, 0.3)'
					: 'rgba(113, 136, 150, 0.3)'
				ctx.beginPath()
				ctx.arc(x, y, toolRadius, 0, 2 * Math.PI)
				ctx.fill()
				ctx.fillStyle = '#718896'
				ctx.beginPath()
				ctx.arc(x, y, 8, 0, 2 * Math.PI)
				ctx.fill()
				ctx.strokeStyle = isOutOfBounds ? '#dc3545' : '#2D2D2D'
				ctx.lineWidth = 2
				ctx.beginPath()
				ctx.arc(x, y, toolRadius, 0, 2 * Math.PI)
				ctx.stroke()
			} else {
				const w = (currentToolInfo.width || 8) * scale
				const h = (currentToolInfo.height || 8) * scale
				isOutOfBounds =
					currentPosition.x - w / 2 < 0 ||
					currentPosition.x + w / 2 > safeWidth * scale ||
					currentPosition.y - h / 2 < 0 ||
					currentPosition.y + h / 2 > safeHeight * scale

				ctx.fillStyle = isOutOfBounds
					? 'rgba(220, 53, 69, 0.3)'
					: 'rgba(113, 136, 150, 0.3)'
				ctx.fillRect(x - w / 2, y - h / 2, w, h)
				ctx.fillStyle = '#718896'
				ctx.fillRect(x - 4, y - 4, 8, 8)
				ctx.strokeStyle = isOutOfBounds ? '#dc3545' : '#2D2D2D'
				ctx.lineWidth = 2
				ctx.strokeRect(x - w / 2, y - h / 2, w, h)
			}

			setToolOutOfBounds(isOutOfBounds)
		}
	}, [holes, currentPosition, materialSize, toolLibrary])

	useEffect(() => {
		drawSimulation()
	}, [drawSimulation])

	const calculateDistance = (x1, y1, x2, y2) => {
		return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2))
	}

	const runSimulation = async () => {
		if (isRunning) return
		const { operations, errors: parseErrors } = parseGCode(code)
		if (parseErrors.length > 0) {
			setErrors(parseErrors)
			return
		}
		operationsRef.current = operations
		setErrors([])
		setIsRunning(true)
		isRunningRef.current = true
		setHoles([])
		setCurrentPosition({ x: 0, y: 0 })
		setCurrentLine(-1)
		setDebugLog([])
		setToolOutOfBounds(false)
		setReport(null)
		startTimeRef.current = Date.now()
		totalMoveDistanceRef.current = 0
		drillTimeRef.current = 0
		let lastX = 0
		let lastY = 0
		let holeCount = 0
		currentToolRef.current = 1

		for (let i = 0; i < operations.length; i++) {
			if (!isRunningRef.current) break
			const op = operations[i]
			setCurrentLine(op.line)

			if (op.type === 'tool_change') {
				currentToolRef.current = op.toolNumber
				const logEntry = {
					timestamp: new Date().toLocaleTimeString(),
					operation: `Смена инструмента на T${op.toolNumber} (${
						toolLibrary[op.toolNumber]?.name || 'Неизвестен'
					})`,
					line: op.line + 1,
				}
				setDebugLog(prev => [...prev.slice(-19), logEntry])
				await new Promise(resolve => setTimeout(resolve, simulationSpeed / 4))
				continue
			}

			const toolInfo = toolLibrary[op.tool] || {
				diameter: 8,
				name: 'Неизвестен',
			}
			const logEntry = {
				timestamp: new Date().toLocaleTimeString(),
				operation:
					op.type === 'move'
						? 'Перемещение'
						: op.type === 'drill'
						? 'Пробивка'
						: 'Завершение',
				x: op.x?.toFixed(1) || '0',
				y: op.y?.toFixed(1) || '0',
				diameter: op.diameter?.toFixed(1) || 'N/A',
				tool: op.tool,
				toolName: toolInfo.name,
				line: op.line + 1,
			}
			setDebugLog(prev => [...prev.slice(-19), logEntry])

			if (op.type === 'move') {
				const dist = calculateDistance(lastX, lastY, op.x, op.y)
				totalMoveDistanceRef.current += dist
				lastX = op.x
				lastY = op.y
				setCurrentPosition({ x: op.x, y: op.y })
				await new Promise(resolve => setTimeout(resolve, simulationSpeed / 2))
			} else if (op.type === 'drill') {
				const dist = calculateDistance(lastX, lastY, op.x, op.y)
				totalMoveDistanceRef.current += dist
				lastX = op.x
				lastY = op.y
				setCurrentPosition({ x: op.x, y: op.y })
				await new Promise(resolve => setTimeout(resolve, simulationSpeed / 2))
				setHoles(prev => [
					...prev,
					{ x: op.x, y: op.y, diameter: op.diameter, tool: op.tool },
				])
				holeCount++
				drillTimeRef.current += simulationSpeed / 2
				await new Promise(resolve => setTimeout(resolve, simulationSpeed / 2))
			} else if (op.type === 'end') {
				break
			}
		}

		const endTime = Date.now()
		const totalTimeMs = endTime - startTimeRef.current
		const totalTimeSec = totalTimeMs / 1000
		const totalTimeMin = totalTimeSec / 60
		const holesPerMinute = totalTimeMin > 0 ? holeCount / totalTimeMin : 0
		const efficiency =
			totalTimeSec > 0 ? drillTimeRef.current / 1000 / totalTimeSec : 0
		const reportData = {
			totalTimeSec: totalTimeSec.toFixed(1),
			totalTimeMin: totalTimeMin.toFixed(2),
			holeCount,
			holesPerMinute: holesPerMinute.toFixed(1),
			totalMoveDistance: totalMoveDistanceRef.current.toFixed(1),
			efficiency: (efficiency * 100).toFixed(1),
			completionTime: new Date(),
		}
		setReport(reportData)
		setIsRunning(false)
		isRunningRef.current = false
		setCurrentLine(-1)
	}

	const stopSimulation = () => {
		setIsRunning(false)
		isRunningRef.current = false
	}

	const resetSimulation = () => {
		setIsRunning(false)
		isRunningRef.current = false
		setHoles([])
		setCurrentPosition({ x: 0, y: 0 })
		setCurrentLine(-1)
		setErrors([])
		setDebugLog([])
		setToolOutOfBounds(false)
		setReport(null)
		currentToolRef.current = 1
	}

	const downloadGCode = () => {
		const blob = new Blob([code], { type: 'text/plain' })
		const url = URL.createObjectURL(blob)
		const a = document.createElement('a')
		a.href = url
		a.download = 'amada_program.nc'
		document.body.appendChild(a)
		a.click()
		document.body.removeChild(a)
		URL.revokeObjectURL(url)
	}

	const jumpToLine = lineIndex => {
		if (lineIndex < 0 || lineIndex >= operationsRef.current.length) return
		const op = operationsRef.current[lineIndex]
		setCurrentLine(op.line)
		if (op.type === 'tool_change') {
			currentToolRef.current = op.toolNumber
			setCurrentPosition({ x: 0, y: 0 })
		} else {
			setCurrentPosition({ x: op.x, y: op.y })
		}
		const newHoles = []
		for (let i = 0; i <= lineIndex; i++) {
			const currentOp = operationsRef.current[i]
			if (currentOp.type === 'drill') {
				newHoles.push({
					x: currentOp.x,
					y: currentOp.y,
					diameter: currentOp.diameter,
					tool: currentOp.tool,
				})
			}
		}
		setHoles(newHoles)
		const safeWidth = materialSize.width > 0 ? materialSize.width : 600
		const safeHeight = materialSize.height > 0 ? materialSize.height : 300
		let isOutOfBounds = false
		if (op.type !== 'tool_change') {
			const currentToolInfo = toolLibrary[currentToolRef.current] || {
				diameter: 8,
			}
			const isRound = currentToolInfo.category === 'Круглые'
			if (isRound) {
				isOutOfBounds =
					op.x - currentToolInfo.diameter / 2 < 0 ||
					op.x + currentToolInfo.diameter / 2 > safeWidth ||
					op.y - currentToolInfo.diameter / 2 < 0 ||
					op.y + currentToolInfo.diameter / 2 > safeHeight
			} else {
				const w = currentToolInfo.width || 8
				const h = currentToolInfo.height || 8
				isOutOfBounds =
					op.x - w / 2 < 0 ||
					op.x + w / 2 > safeWidth ||
					op.y - h / 2 < 0 ||
					op.y + h / 2 > safeHeight
			}
		}
		setToolOutOfBounds(isOutOfBounds)
	}

	const categories = useMemo(() => {
		const cats = {}
		Object.entries(Templates).forEach(([key, template]) => {
			if (!cats[template.category]) cats[template.category] = []
			cats[template.category].push({ key, ...template })
		})
		return cats
	}, [])

	const toolCategories = useMemo(() => {
		const cats = {}
		Object.entries(toolLibrary).forEach(([pos, tool]) => {
			if (!cats[tool.category]) cats[tool.category] = []
			cats[tool.category].push({ position: parseInt(pos), ...tool })
		})
		return cats
	}, [toolLibrary])

	useEffect(() => {
		const tools = extractUsedToolsFromCode(code)
		setUsedTools(tools)
	}, [code, extractUsedToolsFromCode])

	useEffect(() => {
		if (!editorRef.current) return
		const extensions = [
			lineNumbers(),
			highlightActiveLineGutter(),
			syntaxHighlighting(gcodeHighlight),
			StreamLanguage.define(gcodeConfig),
			keymap.of(defaultKeymap),
			readOnlyCompartment.of(EditorState.readOnly.of(false)),
			EditorView.updateListener.of(update => {
				if (update.docChanged) {
					const newCode = update.state.doc.toString()
					setCode(newCode)
					setErrors([])
					setDebugLog([])
					setToolOutOfBounds(false)
				}
			}),
			EditorView.theme({
				'&': {
					height: '24rem',
					fontSize: '0.875rem',
					fontFamily: "'Fira Code', 'Courier New', monospace",
				},
				'.cm-content': {
					padding: '1rem',
				},
				'.cm-gutters': {
					backgroundColor: '#ffffff',
					borderRight: '2px solid #e9ecef',
					color: '#718896',
				},
				'.cm-activeLineGutter': {
					backgroundColor: '#f8f9fa',
					color: '#2D2D2D',
				},
			}),
		]
		const state = EditorState.create({
			doc: code,
			extensions,
		})
		const view = new EditorView({
			state,
			parent: editorRef.current,
		})
		viewRef.current = view
		return () => {
			view.destroy()
		}
	}, [])

	// Update code in editor
	useEffect(() => {
		if (viewRef.current) {
			const currentDoc = viewRef.current.state.doc.toString()
			if (currentDoc !== code) {
				viewRef.current.dispatch({
					changes: {
						from: 0,
						to: viewRef.current.state.doc.length,
						insert: code,
					},
				})
			}
		}
	}, [code])

	// Update readonly state
	useEffect(() => {
		if (viewRef.current) {
			viewRef.current.dispatch({
				effects: readOnlyCompartment.reconfigure(
					EditorState.readOnly.of(isRunning)
				),
			})
		}
	}, [isRunning, readOnlyCompartment])

	return (
		<>
			<header className='header'>
				<div className='app-container'>
					<div className='header-content'>
						<div className='logo'>
							<div className='logo-icon'>A</div>
							<div className='logo-text'>
								<h1>Amada CNC Simulator</h1>
								<p>Координатно-револьверный пробивной пресс</p>
							</div>
						</div>
						<div className='header-actions'>
							<div className='templates-dropdown'>
								<button
									onClick={() => setShowTemplates(!showTemplates)}
									className='btn btn-secondary'
								>
									<Grid3X3 size={16} />
									Заготовки
									<ChevronDown size={16} style={{ marginLeft: '0.5rem' }} />
								</button>
								{showTemplates && (
									<div className='templates-menu'>
										{Object.entries(categories).map(([category, items]) => (
											<div key={category}>
												<div className='category-title'>{category}</div>
												{items.map(item => (
													<div
														key={item.key}
														className='template-item'
														onClick={() => applyTemplate(item.key)}
													>
														{item.name}
													</div>
												))}
											</div>
										))}
									</div>
								)}
							</div>
							<button onClick={downloadGCode} className='btn btn-primary'>
								<Download size={16} />
								Скачать
							</button>
						</div>
					</div>
				</div>
			</header>
			<div className='app-container'>
				<div className='main-content'>
					<div className='grid'>
						<div className='card'>
							<div className='card-header'>
								<div className='card-title'>
									<Code size={20} />
									G-код
								</div>
								<div
									style={{
										display: 'flex',
										alignItems: 'center',
										gap: '0.75rem',
										flexWrap: 'wrap',
									}}
								>
									<span
										style={{
											fontSize: '0.875rem',
											color: '#718896',
											fontWeight: '600',
										}}
									>
										Строка:
									</span>
									<span className='current-line'>
										{currentLine >= 0 ? currentLine + 1 : '-'}
									</span>
								</div>
							</div>
							<div className='card-body'>
								<div className='code-editor-container' ref={editorRef} />
								{errors.length > 0 && (
									<div className='error-list'>
										{errors.map((error, index) => (
											<div key={index} className='error-item'>
												Строка {error.line + 1}: {error.message}
											</div>
										))}
									</div>
								)}
								<div className='code-hints'>
									<p>• G00 X__ Y__ - Быстрое перемещение</p>
									<p>• G81 X__ Y__ D__ - Пробивка отверстия</p>
									<p>• Txx - Смена инструмента (xx = номер позиции)</p>
									<p>• G90 - Абсолютные координаты (по умолчанию)</p>
									<p>• G91 - Относительные координаты</p>
									<p>• M30 - Конец программы</p>
									<p>• (комментарий) - Комментарии в скобках игнорируются</p>
									<p>• % - Маркеры начала/конца программы игнорируются</p>
								</div>
							</div>
						</div>
						<div
							style={{
								display: 'flex',
								flexDirection: 'column',
								gap: '1.5rem',
							}}
						>
							<div className='card'>
								<div className='card-body'>
									<div
										style={{
											display: 'flex',
											justifyContent: 'space-between',
											alignItems: 'center',
											marginBottom: '1.25rem',
											flexWrap: 'wrap',
											gap: '0.75rem',
										}}
									>
										<div className='card-title'>
											<Eye size={20} />
											Симуляция
										</div>
										<div
											style={{
												display: 'flex',
												alignItems: 'center',
												gap: '0.5rem',
												fontSize: '0.875rem',
												color: '#718896',
											}}
										>
											<Settings size={16} />
											Настройки
										</div>
									</div>
									<div className='form-grid'>
										<div className='form-group'>
											<label className='form-label'>
												Ширина материала (мм)
											</label>
											<input
												type='text'
												inputMode='numeric'
												value={materialSize.width}
												onChange={e => {
													const val = e.target.value.replace(/\D/g, '')
													setMaterialSize(prev => ({
														...prev,
														width: val === '' ? 1 : parseInt(val),
													}))
												}}
												className='form-control'
											/>
										</div>
										<div className='form-group'>
											<label className='form-label'>
												Высота материала (мм)
											</label>
											<input
												type='text'
												inputMode='numeric'
												value={materialSize.height}
												onChange={e => {
													const val = e.target.value.replace(/\D/g, '')
													setMaterialSize(prev => ({
														...prev,
														height: val === '' ? 1 : parseInt(val),
													}))
												}}
												className='form-control'
											/>
										</div>
										<div className='form-group'>
											<label className='form-label'>
												Скорость симуляции (мс)
											</label>
											<input
												type='range'
												min='100'
												max='3000'
												step='100'
												value={simulationSpeed}
												onChange={e =>
													setSimulationSpeed(parseInt(e.target.value))
												}
												className='form-control'
											/>
											<span
												style={{
													fontSize: '0.75rem',
													color: '#718896',
													marginTop: '0.5rem',
													display: 'block',
												}}
											>
												{simulationSpeed} мс
											</span>
										</div>
									</div>
									<div className='controls-row'>
										{!isRunning ? (
											<button
												onClick={runSimulation}
												className='btn btn-success btn-full'
											>
												<Play size={16} />
												Запустить
											</button>
										) : (
											<button
												onClick={stopSimulation}
												className='btn btn-danger btn-full'
											>
												<Pause size={16} />
												Остановить
											</button>
										)}
										<button onClick={resetSimulation} className='btn btn-dark'>
											<RotateCcw size={16} />
										</button>
									</div>
									{operationsRef.current.length > 0 && (
										<div className='jump-controls'>
											<label style={{ fontSize: '0.875rem', color: '#718896' }}>
												Перемотка к строке:
											</label>
											<input
												type='number'
												min='1'
												max={operationsRef.current.length}
												className='jump-input'
												onChange={e => {
													const lineNum = parseInt(e.target.value) - 1
													if (!isNaN(lineNum)) jumpToLine(lineNum)
												}}
											/>
										</div>
									)}
								</div>
							</div>
							<div className='card'>
								<div className='card-body'>
									<h3
										style={{
											fontSize: '1.125rem',
											fontWeight: '700',
											marginBottom: '1rem',
											color: '#2D2D2D',
										}}
									>
										Визуализация
									</h3>
									<div className='canvas-container'>
										<canvas
											ref={canvasRef}
											width={600}
											height={400}
											className='canvas-element'
										/>
										{toolOutOfBounds && (
											<div className='out-of-bounds-warning'>
												<AlertTriangle size={16} />
												Инструмент выходит за границы материала!
											</div>
										)}
									</div>
									<div className='canvas-info'>
										<p>
											• Серый круг/прямоугольник: текущее положение инструмента
										</p>
										<p>• Полупрозрачная фигура: зона резки инструмента</p>
										<p>
											• Красный цвет: инструмент выходит за границы материала
										</p>
										<p>• Черные фигуры: пробитые отверстия</p>
										<p>
											• Размеры: {materialSize.width} × {materialSize.height} мм
										</p>
									</div>
								</div>
							</div>
						</div>
						<div className='tools-panel'>
							<div className='tools-header'>
								<div className='card-title'>
									<Wrench size={20} />
									Библиотека инструментов
								</div>
							</div>
							<div className='tools-content'>
								{Object.entries(toolCategories).map(([category, tools]) => (
									<div key={category} className='tool-category'>
										<div className='tool-category-title'>{category}</div>
										{tools.map(tool => (
											<div
												key={tool.position}
												className={`tool-item ${
													usedTools.has(tool.position) ? 'used' : ''
												}`}
											>
												<div className='tool-info'>
													{usedTools.has(tool.position) ? (
														<CheckCircle size={16} className='tool-used' />
													) : (
														<Circle size={16} className='tool-not-used' />
													)}
													<span>
														T{tool.position.toString().padStart(2, '0')}
													</span>
													<span
														style={{
															marginLeft: '0.5rem',
															fontSize: '0.875rem',
															color: '#718896',
														}}
													>
														{tool.name}
													</span>
												</div>
												<span>
													{tool.diameter > 0
														? `${tool.diameter} мм`
														: `${tool.width}×${tool.height} мм`}
												</span>
											</div>
										))}
									</div>
								))}
							</div>
						</div>
					</div>
					<div className='report-panel'>
						<div className='report-header'>
							<div className='card-title'>
								<FileText size={20} />
								Отчет по обработке
							</div>
							{report && (
								<span style={{ fontSize: '0.875rem', color: '#718896' }}>
									{report.completionTime.toLocaleString('ru-RU')}
								</span>
							)}
						</div>
						<div className='report-content'>
							{!report ? (
								<div className='report-placeholder'>
									<Info size={24} style={{ marginBottom: '1rem' }} />
									<p>Отчет появится после завершения обработки детали</p>
								</div>
							) : (
								<div className='report-grid'>
									<div className='report-item'>
										<div className='report-label'>
											<Clock size={16} /> Общее время
										</div>
										<div className='report-value'>
											{report.totalTimeMin} мин ({report.totalTimeSec} сек)
										</div>
									</div>
									<div className='report-item'>
										<div className='report-label'>
											<Wrench size={16} /> Отверстий
										</div>
										<div className='report-value'>{report.holeCount}</div>
									</div>
									<div className='report-item'>
										<div className='report-label'>
											<BarChart3 size={16} /> Производительность
										</div>
										<div className='report-value'>
											{report.holesPerMinute} отв/мин
										</div>
									</div>
									<div className='report-item'>
										<div className='report-label'>
											<Ruler size={16} /> Перемещения
										</div>
										<div className='report-value'>
											{report.totalMoveDistance} мм
										</div>
									</div>
									<div className='report-item'>
										<div className='report-label'>
											<Percent size={16} /> Эффективность
										</div>
										<div className='report-value'>{report.efficiency}%</div>
									</div>
									<div className='report-item'>
										<div className='report-label'>
											<Calendar size={16} /> Дата завершения
										</div>
										<div className='report-value'>
											{report.completionTime.toLocaleDateString('ru-RU')}
										</div>
									</div>
								</div>
							)}
						</div>
					</div>
					<div className='debug-panel'>
						<div
							className='debug-header'
							onClick={() => setShowDebugPanel(!showDebugPanel)}
						>
							<div className='card-title'>
								<Code size={20} />
								Панель отладки
							</div>
							{showDebugPanel ? (
								<Minimize2 size={16} />
							) : (
								<Maximize2 size={16} />
							)}
						</div>
						{showDebugPanel && (
							<div className='debug-content'>
								<div className='debug-coordinates'>
									<div className='coord-card'>
										<div className='coord-label'>Текущая X</div>
										<div className='coord-value'>
											{currentPosition.x.toFixed(1)}
										</div>
									</div>
									<div className='coord-card'>
										<div className='coord-label'>Текущая Y</div>
										<div className='coord-value'>
											{currentPosition.y.toFixed(1)}
										</div>
									</div>
									<div className='coord-card'>
										<div className='coord-label'>Инструмент</div>
										<div className='coord-value'>
											T{currentToolRef.current} (
											{toolLibrary[currentToolRef.current]?.name ||
												'Неизвестен'}
											)
										</div>
									</div>
									<div className='coord-card'>
										<div className='coord-label'>Отверстий</div>
										<div className='coord-value'>{holes.length}</div>
									</div>
								</div>
								<div>
									<h4
										style={{
											fontSize: '1rem',
											fontWeight: '600',
											marginBottom: '0.75rem',
										}}
									>
										Лог операций
									</h4>
									<div className='debug-log'>
										{debugLog.length > 0 ? (
											debugLog.map((entry, index) => (
												<div key={index} className='log-entry'>
													<div className='log-time'>{entry.timestamp}</div>
													<div className='log-details'>
														{entry.operation} (строка {entry.line})
														{entry.x && entry.y && `, X${entry.x}, Y${entry.y}`}
														{entry.diameter &&
															entry.diameter !== 'N/A' &&
															`, D${entry.diameter}`}
														{entry.toolName && ` - ${entry.toolName}`}
													</div>
												</div>
											))
										) : (
											<div style={{ color: '#718896', fontStyle: 'italic' }}>
												Лог пуст. Запустите симуляцию для просмотра операций.
											</div>
										)}
									</div>
								</div>
							</div>
						)}
					</div>
				</div>
			</div>
		</>
	)
}

export default App
