<script setup lang="ts">
/** 位次走势 + 招生计划：ECharts 按需加载，主题切换时重建配色。 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SchoolDetail } from '../../api/gaokao'
import { theme } from '../../design-system/theme'

const props = defineProps<{ series: Array<{ name: string; trend: SchoolDetail['trend'] }>; rank?: number | null }>()
const el = ref<HTMLElement | null>(null)
let chart: { setOption: (o: object, clear?: boolean) => void; resize: () => void; dispose: () => void } | null = null
let observer: ResizeObserver | null = null
let gone = false

function css(name: string) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() }
function render() {
  if (!chart) return
  const colors = [css('--hue-gaokao'), css('--hue-chat'), css('--hue-games')]
  const years = [...new Set(props.series.flatMap((s) => s.trend.map((t) => t.year)))].sort()
  const text = css('--text'), line = css('--border')
  const pick = (s: (typeof props.series)[number], field: 'min_rank' | 'plan') => years.map((y) => s.trend.find((t) => t.year === y)?.[field] ?? null)
  chart.setOption({
    color: colors, animationDuration: 600, animationEasing: 'cubicOut',
    grid: [{ left: 62, right: 16, top: 34, height: '46%' }, { left: 62, right: 16, bottom: 28, height: '22%' }],
    legend: props.series.length > 1 ? { top: 0, right: 0, itemWidth: 18, textStyle: { color: text }, data: props.series.map((s) => s.name) } : undefined,
    tooltip: { trigger: 'axis', backgroundColor: css('--surface'), borderColor: line, textStyle: { color: css('--text-h') } },
    xAxis: [0, 1].map((i) => ({ type: 'category', gridIndex: i, data: years.map((y) => `${y}`), axisLabel: { color: text, show: i === 1 }, axisLine: { lineStyle: { color: line } }, axisTick: { show: false } })),
    yAxis: [
      // 位次越小越难，纵轴反向，线往上走代表越来越难考
      { type: 'value', inverse: true, scale: true, name: '最低位次', nameTextStyle: { color: text }, nameLocation: 'start', splitNumber: 4, axisLabel: { color: text }, splitLine: { lineStyle: { color: line } } },
      { type: 'value', gridIndex: 1, name: '计划数', nameTextStyle: { color: text }, axisLabel: { color: text }, splitNumber: 2, splitLine: { lineStyle: { color: line } } },
    ],
    series: [
      ...props.series.map((s, i) => ({ name: s.name, type: 'line', data: pick(s, 'min_rank'), symbolSize: 9, lineStyle: { width: 3 }, connectNulls: true, smooth: 0.25,
        markLine: i === 0 && props.rank ? { silent: true, symbol: 'none', lineStyle: { color: css('--text-h'), type: 'dashed' }, label: { formatter: '你的位次', color: text, position: 'insideEndTop' }, data: [{ yAxis: props.rank }] } : undefined })),
      ...props.series.map((s) => ({ name: s.name, type: 'bar', xAxisIndex: 1, yAxisIndex: 1, data: pick(s, 'plan'), barMaxWidth: 26, itemStyle: { borderRadius: [5, 5, 0, 0], opacity: 0.75 } })),
    ],
  }, true)
}
onMounted(async () => {
  const [{ init, use }, { LineChart, BarChart }, { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent }, { SVGRenderer }] = await Promise.all([
    import('echarts/core'), import('echarts/charts'), import('echarts/components'), import('echarts/renderers'),
  ])
  if (gone || !el.value) return
  use([LineChart, BarChart, GridComponent, LegendComponent, TooltipComponent, MarkLineComponent, SVGRenderer])
  chart = init(el.value, undefined, { renderer: 'svg' }) as unknown as typeof chart
  render()
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(el.value)
})
watch(() => [props.series, props.rank, theme.value], () => requestAnimationFrame(render), { deep: true })
onBeforeUnmount(() => { gone = true; observer?.disconnect(); chart?.dispose() })
</script>

<template><div ref="el" class="chart" role="img" aria-label="历年最低位次与招生计划走势" /></template>
<style scoped>.chart { width: 100%; height: 320px; }</style>
