const Templates = {
	perforated: {
		name: 'Перфорированный лист',
		category: 'Основные узоры',
		generate: () => {
			const width = 600
			const height = 300
			let gcode = 'G90\nT01\n'
			for (let y = 50; y <= height - 50; y += 50) {
				const startX = Math.floor((y - 50) / 50) % 2 === 0 ? 50 : 75
				gcode += `G00 X${startX}.0 Y${y}.0\n`
				for (let x = startX; x <= width - (startX === 50 ? 50 : 25); x += 50) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	multiTool: {
		name: 'Многопозиционная обработка',
		category: 'Промышленные',
		generate: () => {
			const width = 600
			const height = 300
			let gcode = 'G90\nT01\n'
			gcode += 'G00 X50.0 Y50.0\n'
			gcode += 'G81 X50.0 Y50.0\n'
			gcode += 'G81 X100.0 Y50.0\n'
			gcode += 'T02\n'
			gcode += 'G81 X150.0 Y50.0\n'
			gcode += 'G81 X200.0 Y50.0\n'
			gcode += 'T21\n'
			gcode += 'G81 X250.0 Y50.0\n'
			gcode += 'G00 X0.0 Y0.0\nM30'
			return { gcode, width, height }
		},
	},
	grid: {
		name: 'Прямоугольная сетка',
		category: 'Основные узоры',
		generate: () => {
			const width = 500
			const height = 400
			let gcode = 'G90\nT01\n'
			for (let y = 40; y <= height - 40; y += 40) {
				gcode += `G00 X40.0 Y${y}.0\n`
				for (let x = 40; x <= width - 40; x += 40) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	circular: {
		name: 'Круговая сетка',
		category: 'Основные узоры',
		generate: () => {
			const width = 500
			const height = 500
			const centerX = width / 2
			const centerY = height / 2
			let gcode = 'G90\nT01\n'
			const rings = 4
			const ringSpacing = 60
			for (let ring = 1; ring <= rings; ring++) {
				const radius = ring * ringSpacing
				const holesInRing = Math.floor((2 * Math.PI * radius) / 50)
				for (let i = 0; i < holesInRing; i++) {
					const angle = (i / holesInRing) * 2 * Math.PI
					const x = centerX + radius * Math.cos(angle)
					const y = centerY + radius * Math.sin(angle)
					gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	ventilation: {
		name: 'Вентиляционные отверстия',
		category: 'Промышленные',
		generate: () => {
			const width = 600
			const height = 300
			let gcode = 'G90\nT02\n'
			for (let x = 100; x <= width - 100; x += 100) {
				gcode += `G81 X${x}.0 Y50.0\n`
			}
			for (let x = 75; x <= width - 75; x += 150) {
				gcode += `G81 X${x}.0 Y150.0\n`
			}
			for (let x = 100; x <= width - 100; x += 100) {
				gcode += `G81 X${x}.0 Y250.0\n`
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	mounting: {
		name: 'Монтажные отверстия',
		category: 'Промышленные',
		generate: () => {
			const width = 400
			const height = 300
			let gcode = 'G90\nT04\n'
			gcode += `G81 X20.0 Y20.0\n`
			gcode += `G81 X${width - 20}.0 Y20.0\n`
			gcode += `G81 X20.0 Y${height - 20}.0\n`
			gcode += `G81 X${width - 20}.0 Y${height - 20}.0\n`
			gcode += `G81 X${width / 2}.0 Y50.0\n`
			gcode += `G81 X${width / 2}.0 Y${height - 50}.0\n`
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	electrical: {
		name: 'Электрические крепления',
		category: 'Промышленные',
		generate: () => {
			const width = 500
			const height = 200
			let gcode = 'G90\nT03\n'
			for (let y = 50; y <= height - 50; y += 50) {
				for (let x = 30; x <= width - 30; x += 60) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	floral: {
		name: 'Цветочный узор',
		category: 'Декоративные',
		generate: () => {
			const width = 500
			const height = 500
			const centerX = width / 2
			const centerY = height / 2
			let gcode = 'G90\nT01\n'
			gcode += `G81 X${centerX}.0 Y${centerY}.0\n`
			const petalRadius = 80
			for (let i = 0; i < 8; i++) {
				const angle = (i / 8) * 2 * Math.PI
				const x = centerX + petalRadius * Math.cos(angle)
				const y = centerY + petalRadius * Math.sin(angle)
				gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
			}
			const outerRadius = 150
			const outerHoles = 12
			for (let i = 0; i < outerHoles; i++) {
				const angle = (i / outerHoles) * 2 * Math.PI
				const x = centerX + outerRadius * Math.cos(angle)
				const y = centerY + outerRadius * Math.sin(angle)
				gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	geometric: {
		name: 'Геометрический узор',
		category: 'Декоративные',
		generate: () => {
			const width = 600
			const height = 400
			let gcode = 'G90\nT01\n'
			const triangleSize = 100
			for (let y = 100; y <= height - 100; y += 150) {
				for (let x = 100; x <= width - 100; x += 200) {
					gcode += `G81 X${x}.0 Y${y - triangleSize / 2}.0\n`
					gcode += `G81 X${x - triangleSize / 2}.0 Y${y + triangleSize / 2}.0\n`
					gcode += `G81 X${x + triangleSize / 2}.0 Y${y + triangleSize / 2}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	wave: {
		name: 'Волнообразный узор',
		category: 'Декоративные',
		generate: () => {
			const width = 600
			const height = 300
			let gcode = 'G90\nT01\n'
			for (let x = 50; x <= width - 50; x += 25) {
				const y = 150 + 80 * Math.sin((x / 600) * 4 * Math.PI)
				gcode += `G81 X${x}.0 Y${y.toFixed(1)}\n`
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	speaker: {
		name: 'Акустическая решетка',
		category: 'Специализированные',
		generate: () => {
			const width = 400
			const height = 200
			let gcode = 'G90\nT03\n'
			for (let y = 30; y <= height - 30; y += 15) {
				const offset = (Math.floor((y - 30) / 15) % 2) * 7.5
				for (let x = 30 + offset; x <= width - 30; x += 15) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	filter: {
		name: 'Фильтрационная сетка',
		category: 'Специализированные',
		generate: () => {
			const width = 500
			const height = 300
			let gcode = 'G90\nT05\n'
			for (let y = 20; y <= height - 20; y += 10) {
				for (let x = 20; x <= width - 20; x += 10) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	heatSink: {
		name: 'Радиатор охлаждения',
		category: 'Специализированные',
		generate: () => {
			const width = 300
			const height = 400
			let gcode = 'G90\nT02\n'
			for (let x = 50; x <= width - 50; x += 50) {
				for (let y = 40; y <= height - 40; y += 40) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	lattice: {
		name: 'Решетчатый узор',
		category: 'Архитектурные',
		generate: () => {
			const width = 600
			const height = 400
			let gcode = 'G90\nT01\n'
			for (let i = 0; i < 8; i++) {
				const x1 = i * 75
				const y1 = 0
				const x2 = 0
				const y2 = i * 50
				if (x1 <= width && y1 <= height) {
					gcode += `G81 X${x1}.0 Y${y1}.0\n`
				}
				if (x2 <= width && y2 <= height) {
					gcode += `G81 X${x2}.0 Y${y2}.0\n`
				}
			}
			for (let i = 0; i < 8; i++) {
				const x1 = width - i * 75
				const y1 = 0
				const x2 = width
				const y2 = i * 50
				if (x1 >= 0 && y1 <= height) {
					gcode += `G81 X${x1}.0 Y${y1}.0\n`
				}
				if (x2 >= 0 && y2 <= height) {
					gcode += `G81 X${x2}.0 Y${y2}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	ornamental: {
		name: 'Орнаментальный узор',
		category: 'Архитектурные',
		generate: () => {
			const width = 500
			const height = 500
			let gcode = 'G90\nT01\n'
			const border = 50
			for (let x = border; x <= width - border; x += 40) {
				gcode += `G81 X${x}.0 Y${border}.0\n`
				gcode += `G81 X${x}.0 Y${height - border}.0\n`
			}
			for (let y = border; y <= height - border; y += 40) {
				gcode += `G81 X${border}.0 Y${y}.0\n`
				gcode += `G81 X${width - border}.0 Y${y}.0\n`
			}
			gcode += `G81 X${width / 2}.0 Y${border}.0\n`
			gcode += `G81 X${width / 2}.0 Y${height - border}.0\n`
			gcode += `G81 X${border}.0 Y${height / 2}.0\n`
			gcode += `G81 X${width - border}.0 Y${height / 2}.0\n`
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	custom1: {
		name: 'Сердце',
		category: 'Фигуры',
		generate: () => {
			const width = 400
			const height = 300
			const centerX = width / 2
			const centerY = height / 2
			let gcode = 'G90\nT01\n'
			for (let t = 0; t <= 2 * Math.PI; t += 0.2) {
				const x = 16 * Math.pow(Math.sin(t), 3)
				const y = -(
					13 * Math.cos(t) -
					5 * Math.cos(2 * t) -
					2 * Math.cos(3 * t) -
					Math.cos(4 * t)
				)
				const scaledX = centerX + x * 3
				const scaledY = centerY + y * 3
				if (
					scaledX >= 0 &&
					scaledX <= width &&
					scaledY >= 0 &&
					scaledY <= height
				) {
					gcode += `G81 X${scaledX.toFixed(1)} Y${scaledY.toFixed(1)}\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	custom2: {
		name: 'Звезда',
		category: 'Фигуры',
		generate: () => {
			const width = 400
			const height = 400
			const centerX = width / 2
			const centerY = height / 2
			let gcode = 'G90\nT02\n'
			const outerRadius = 120
			const innerRadius = 60
			const points = 5
			for (let i = 0; i < points * 2; i++) {
				const radius = i % 2 === 0 ? outerRadius : innerRadius
				const angle = (i / (points * 2)) * 2 * Math.PI - Math.PI / 2
				const x = centerX + radius * Math.cos(angle)
				const y = centerY + radius * Math.sin(angle)
				gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	custom3: {
		name: 'Спираль',
		category: 'Фигуры',
		generate: () => {
			const width = 500
			const height = 500
			const centerX = width / 2
			const centerY = height / 2
			let gcode = 'G90\nT03\n'
			for (let t = 0; t <= 10; t += 0.3) {
				const radius = t * 20
				const angle = t
				const x = centerX + radius * Math.cos(angle)
				const y = centerY + radius * Math.sin(angle)
				if (x >= 20 && x <= width - 20 && y >= 20 && y <= height - 20) {
					gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	honeycomb: {
		name: 'Соты',
		category: 'Дополнительные',
		generate: () => {
			const width = 600
			const height = 400
			let gcode = 'G90\nT01\n'
			const hexWidth = 60
			const hexHeight = (hexWidth * Math.sqrt(3)) / 2
			const cols = Math.floor(width / (hexWidth * 1.5))
			const rows = Math.floor(height / hexHeight)
			for (let row = 0; row < rows; row++) {
				const yOffset = row * hexHeight
				const xOffset = (row % 2) * hexWidth * 0.75
				for (let col = 0; col < cols; col++) {
					const x = 50 + xOffset + col * hexWidth * 1.5
					const y = 50 + yOffset
					if (x <= width - 50 && y <= height - 50) {
						gcode += `G81 X${x.toFixed(1)} Y${y.toFixed(1)}\n`
					}
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	diamond: {
		name: 'Ромбовидный узор',
		category: 'Дополнительные',
		generate: () => {
			const width = 500
			const height = 400
			let gcode = 'G90\nT01\n'
			const spacing = 60
			for (let y = 50; y <= height - 50; y += spacing) {
				const offset = ((Math.floor((y - 50) / spacing) % 2) * spacing) / 2
				for (let x = 50 + offset; x <= width - 50; x += spacing) {
					gcode += `G81 X${x}.0 Y${y}.0\n`
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
	checkerboard: {
		name: 'Шахматная доска',
		category: 'Дополнительные',
		generate: () => {
			const width = 480
			const height = 480
			let gcode = 'G90\nT02\n'
			const squareSize = 60
			for (let row = 0; row < 8; row++) {
				for (let col = 0; col < 8; col++) {
					if ((row + col) % 2 === 0) {
						const x = 60 + col * squareSize
						const y = 60 + row * squareSize
						gcode += `G81 X${x}.0 Y${y}.0\n`
					}
				}
			}
			gcode += `G00 X0.0 Y0.0\nM30`
			return { gcode, width, height }
		},
	},
}

export default Templates
