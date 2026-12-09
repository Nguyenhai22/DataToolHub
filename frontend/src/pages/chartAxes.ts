import type { EChartsOption } from 'echarts'

type AxisKind = 'value' | 'category' | 'time'
type Direction = 'x' | 'y' | 'y2'
type AxisFields = { min?: string; max?: string; step?: string; name?: string; rotation?: string }
export type AxisSettings = { x?: AxisFields; y?: AxisFields; y2?: AxisFields; barGap?: string }

function primaryAxis(option: EChartsOption, direction: Direction) {
  const axis = direction === 'x' ? option.xAxis : option.yAxis
  if(direction==='y2') {
    const sharedGrid=Array.isArray(axis)&&(axis[0]?.gridIndex??0)===(axis[1]?.gridIndex??0)
    return sharedGrid&&Array.isArray(axis)?axis[1]:undefined
  }
  return Array.isArray(axis) ? axis[0] : axis
}

export function axisControls(option: EChartsOption) {
  const kind = (direction: Direction): AxisKind | undefined => {
    const axis = primaryAxis(option,direction)
    return axis?.type === 'value' || axis?.type === 'category' || axis?.type === 'time' ? axis.type : undefined
  }
  const count = (direction:Direction) => {
    const axis=primaryAxis(option,direction)
    return axis?.type==='category' ? axis.data?.length??0 : 0
  }
  return { x:kind('x'), y:kind('y'), y2:kind('y2'), xCount:count('x'), yCount:count('y'), y2Count:count('y2'), bars:Array.isArray(option.series)&&option.series.some(series=>series.type==='bar') }
}

export function applyAxisSettings(option: EChartsOption, settings: AxisSettings) {
  const changes: (()=>void)[]=[]
  for(const direction of ['x','y','y2'] as const) {
    const axis=primaryAxis(option,direction), fields=settings[direction]
    if(!axis||!fields) continue
    const axisLabel=direction==='y2'?'Y phụ':direction.toUpperCase()
    const read=(text:string|undefined,parse:NumberConstructor|typeof Date.parse=Number)=>{
      if(!text?.trim()) return undefined
      const value=parse(text)
      if(!Number.isFinite(value)) throw new Error(`Giá trị trục ${axisLabel} không hợp lệ.`)
      return value
    }
    const rotation=read(fields.rotation)
    if(rotation!==undefined&&(rotation< -90||rotation>90)) throw new Error(`Góc nhãn trục ${axisLabel} phải từ −90° đến 90°.`)
    changes.push(()=>{
      if(fields.name?.trim()) axis.name=fields.name.trim()
      if(rotation!==undefined) axis.axisLabel={...axis.axisLabel,rotate:rotation}
    })
    if(axis.type==='category') {
      const min=read(fields.min), max=read(fields.max), step=read(fields.step)
      const count=axis.data?.length??0
      if([min,max].some(value=>value!==undefined&&(!Number.isInteger(value)||value<1||value>count))
        ||(min!==undefined&&max!==undefined&&min>max)) throw new Error(`Khoảng mục trục ${axisLabel} phải nằm trong 1–${count}, theo thứ tự tăng.`)
      if(step!==undefined&&(!Number.isInteger(step)||step<1)) throw new Error(`Chu kỳ hiện nhãn ${axisLabel} phải là số nguyên ít nhất 1.`)
      changes.push(()=>{
        if(min!==undefined) axis.min=min-1
        if(max!==undefined) axis.max=max-1
        if(step!==undefined) axis.axisLabel={...axis.axisLabel,interval:step-1}
        if((min!==undefined||max!==undefined)&&Array.isArray(option.dataZoom)) {
          option.dataZoom=option.dataZoom.filter(zoom=>direction==='x'?zoom.xAxisIndex!==0:zoom.yAxisIndex!==(direction==='y2'?1:0))
        }
      })
    } else if(axis.type==='value'||axis.type==='time') {
      const parse=axis.type==='time'?Date.parse:Number
      const min=read(fields.min,parse), max=read(fields.max,parse)
      const step=read(fields.step)
      const interval=step===undefined?undefined:step*(axis.type==='time'?86_400_000:1)
      if(min!==undefined&&max!==undefined&&min>=max) throw new Error(`Min trục ${axisLabel} phải nhỏ hơn max.`)
      if(interval!==undefined&&(!Number.isFinite(interval)||interval<=0||(min!==undefined&&max!==undefined&&(max-min)/interval>1000))) {
        throw new Error(`Bước chia trục ${axisLabel} phải dương và không tạo quá 1.000 vạch trong khoảng đã đặt.`)
      }
      changes.push(()=>{
        if(min!==undefined) axis.min=min
        if(max!==undefined) axis.max=max
        if(interval!==undefined) {
          if(axis.type==='value') axis.interval=interval
          else {axis.minInterval=interval;axis.maxInterval=interval}
        }
      })
    }
  }
  if(settings.barGap?.trim()&&Array.isArray(option.series)) {
    const gap=Number(settings.barGap)
    if(!Number.isFinite(gap)||gap<0||gap>90) throw new Error('Khoảng cách nhóm cột phải từ 0 đến 90%.')
    for(const series of option.series) if(series.type==='bar') changes.push(()=>{series.barCategoryGap=`${gap}%`})
  }
  changes.forEach(apply=>apply())
}
