import * as echarts from 'echarts/core';
import { ScatterChart, LineChart, BarChart, RadarChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  MarkAreaComponent,
  RadarComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';

let registered = false;

export function ensureEcharts() {
  if (!registered) {
    echarts.use([
      ScatterChart,
      LineChart,
      BarChart,
      RadarChart,
      GridComponent,
      TooltipComponent,
      LegendComponent,
      MarkLineComponent,
      MarkAreaComponent,
      RadarComponent,
      LabelLayout,
      CanvasRenderer,
    ]);
    registered = true;
  }
  return echarts;
}

ensureEcharts();
export default echarts;
