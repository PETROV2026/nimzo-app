import { Canvas, Circle, DashPathEffect, Path, Skia } from '@shopify/react-native-skia';
import { useMemo, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useController, useWatch } from 'react-hook-form';
import { DialogHeader } from '@/components/dialog-header';
import { TextAction } from '@/components/text-action';
import { useFormReadOnly } from '@/forms/form-context';
import {
  type ChartPoint,
  formatChartNumber as format,
  type FormValues,
  type PumpChartData,
  pumpChartData,
  pumpChartSeries,
  pumpVerdictText,
  type RunResult,
} from '@nimzo/shared';
import { NoteNode } from '@/forms/render-node';
import { type PumpResultKey, pumpResultColumns } from '@/forms/pump-results-layout';
import { landscapeFrame } from '@/lib/landscape-frame';
import { colors } from '@/theme';

const sources = [
  'rated_flow',
  'rated_pressure',
  'max_pressure',
  'pressure_150',
  'rated_speed',
  'performance_runs',
];

const verdictField = 'chart_result';
const chartHeight = 380;
const padding = { left: 56, right: 20, top: 28, bottom: 44 };

const series = {
  test: { label: pumpChartSeries.test.label, color: colors.accent },
  adjusted: { label: pumpChartSeries.adjusted.label, color: colors['primary-strong'] },
  factory: { label: pumpChartSeries.factory.label, color: colors.foreground },
  acceptance: { label: pumpChartSeries.acceptance.label, color: colors.danger },
};

const touchRadius = 28;

type ChartTarget = {
  key: string;
  series: keyof typeof series;
  x: number;
  y: number;
  run?: RunResult;
};

function chartTargets(data: PumpChartData): ChartTarget[] {
  return [
    ...data.factory.map((point, index) => ({
      key: `f-${index}`,
      series: 'factory' as const,
      x: point.x,
      y: point.y,
    })),
    ...data.test.map((point, index) => ({
      key: `t-${index}`,
      series: 'test' as const,
      x: point.x,
      y: point.y,
    })),
    ...data.runs.map((run) => ({
      key: `a-${run.id}`,
      series: 'adjusted' as const,
      x: run.adjustedFlow,
      y: run.adjusted,
      run,
    })),
  ];
}

function PointInfo({ target }: { target: ChartTarget }) {
  const { run } = target;
  return (
    <>
      <Text className="font-sans-semibold text-sm text-background">
        {run ? run.label : series[target.series].label}
      </Text>
      {run ? (
        <Text className="font-sans text-xs text-background">{series.adjusted.label}</Text>
      ) : null}
      <Text className="font-sans text-sm text-background">Flujo: {format(target.x)} GPM</Text>
      <Text className="font-sans text-sm text-background">Presión: {format(target.y)} PSI</Text>
      {run && run.passed !== undefined ? (
        <Text className="font-sans-semibold text-sm text-background">
          {run.passed ? 'Cumple' : 'No cumple'}
        </Text>
      ) : null}
    </>
  );
}

function LegendLine({ color, dashed }: { color: string; dashed?: boolean }) {
  return (
    <View
      className="w-9"
      style={
        dashed
          ? { borderTopWidth: 3, borderStyle: 'dashed', borderColor: color }
          : { height: 3, backgroundColor: color, borderRadius: 2 }
      }
    />
  );
}

function ResultCell({ run, column }: { run: RunResult; column: PumpResultKey }) {
  switch (column) {
    case 'label':
      return <Text className="font-sans-semibold text-base text-foreground">{run.label}</Text>;
    case 'flow':
    case 'net':
      return <Text className="font-sans text-base text-foreground">{format(run[column])}</Text>;
    case 'adjustedFlow':
    case 'adjusted':
      return (
        <Text className="font-sans-semibold text-base text-foreground">{format(run[column])}</Text>
      );
    case 'minimum':
      return (
        <Text className="font-sans-semibold text-base text-danger-strong">
          {format(run.minimum)}
        </Text>
      );
    case 'result':
      return run.passed === undefined ? (
        <Text className="font-sans text-sm text-muted">Sin datos de placa</Text>
      ) : (
        <View
          className={`self-start rounded-full px-3 py-1 ${run.passed ? 'bg-success' : 'bg-danger-strong'}`}
        >
          <Text
            className={`font-sans-semibold text-sm ${run.passed ? 'text-on-success' : 'text-on-danger'}`}
          >
            {run.passed ? 'Cumple' : 'No cumple'}
          </Text>
        </View>
      );
  }
}

function ResultsTable({ runs }: { runs: RunResult[] }) {
  const [width, setWidth] = useState(0);
  const columns = pumpResultColumns(width);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      className="overflow-hidden rounded-xl border border-border"
    >
      <View className="flex-row bg-surface">
        {columns.map((column) => (
          <Text
            key={column.key}
            className="flex-1 px-3 py-3 font-sans-semibold text-sm text-foreground"
          >
            {column.title}
          </Text>
        ))}
      </View>
      {runs.map((run) => (
        <View key={run.id} className="min-h-14 flex-row items-center border-t border-border">
          {columns.map((column) => (
            <View key={column.key} className="flex-1 px-3 py-3">
              <ResultCell run={run} column={column.key} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Verdict({ verdict }: { verdict: 'acceptable' | 'not_acceptable' }) {
  const { field } = useController<FormValues>({ name: verdictField });
  const acceptable = verdict === 'acceptable';
  const applied = field.value === verdict;
  const readOnly = useFormReadOnly();
  return (
    <View
      className={`flex-row flex-wrap items-center gap-3 rounded-lg px-4 py-3 ${acceptable ? 'bg-success/10' : 'bg-danger/10'}`}
    >
      <Text className="flex-1 font-sans-medium text-base text-foreground">
        {pumpVerdictText(verdict)}
      </Text>
      {applied ? (
        <Text className="font-sans-semibold text-sm text-muted">Resultado aplicado</Text>
      ) : readOnly ? null : (
        <TextAction label="Usar este resultado" onPress={() => field.onChange(verdict)} />
      )}
    </View>
  );
}

function ChartPlot({ data, large }: { data: PumpChartData; large?: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const tickText = large ? 'text-sm' : 'text-xs';
  const plotWidth = Math.max(0, size.width - padding.left - padding.right);
  const plotHeight = Math.max(0, size.height - padding.top - padding.bottom);

  const drawing = useMemo(() => {
    if (plotWidth <= 0 || plotHeight <= 0) return null;
    const { maxX, xStep, maxY, yStep } = data.axes;
    const px = (x: number) => padding.left + (x / maxX) * plotWidth;
    const py = (y: number) => padding.top + (1 - y / maxY) * plotHeight;
    const line = (points: ChartPoint[]) => {
      const path = Skia.PathBuilder.Make();
      points.forEach((point, index) => {
        if (index === 0) path.moveTo(px(point.x), py(point.y));
        else path.lineTo(px(point.x), py(point.y));
      });
      return path.build();
    };
    const xTicks = Array.from({ length: Math.floor(maxX / xStep + 1e-9) + 1 }, (_, i) => i * xStep);
    const yTicks = Array.from({ length: Math.floor(maxY / yStep + 1e-9) + 1 }, (_, i) => i * yStep);
    const grid = Skia.PathBuilder.Make();
    for (const tick of xTicks) {
      grid.moveTo(px(tick), py(0));
      grid.lineTo(px(tick), py(maxY));
    }
    for (const tick of yTicks) {
      grid.moveTo(px(0), py(tick));
      grid.lineTo(px(maxX), py(tick));
    }
    const axes = Skia.PathBuilder.Make();
    axes.moveTo(px(0), py(maxY));
    axes.lineTo(px(0), py(0));
    axes.lineTo(px(maxX), py(0));
    return {
      px,
      py,
      xTicks,
      yTicks,
      grid: grid.build(),
      axes: axes.build(),
      test: line(data.test),
      adjusted: line(data.adjusted),
      factory: line(data.factory),
      acceptance: line(data.acceptance),
    };
  }, [data, plotHeight, plotWidth]);

  const [selected, setSelected] = useState<string | null>(null);
  const targets = useMemo(() => chartTargets(data), [data]);
  const picked = targets.find((target) => target.key === selected);

  function select(x: number, y: number) {
    if (!drawing) return;
    let best: ChartTarget | undefined;
    let bestDistance = touchRadius;
    for (const target of targets) {
      const distance = Math.hypot(drawing.px(target.x) - x, drawing.py(target.y) - y);
      if (distance < bestDistance) {
        best = target;
        bestDistance = distance;
      }
    }
    setSelected(best && best.key !== selected ? best.key : null);
  }

  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      style={large ? { flex: 1 } : { height: chartHeight }}
      accessible
      accessibilityLabel={`Curva de desempeño, flujo contra presión, con ${data.runs.length} corridas`}
    >
      {drawing ? (
        <>
          <Pressable
            className="flex-1"
            onPress={(event) => select(event.nativeEvent.locationX, event.nativeEvent.locationY)}
          >
            <Canvas style={{ flex: 1 }}>
              <Path path={drawing.grid} style="stroke" strokeWidth={1} color={colors.border} />
              <Path
                path={drawing.axes}
                style="stroke"
                strokeWidth={2}
                color={colors['border-strong']}
              />
              <Path
                path={drawing.acceptance}
                style="stroke"
                strokeWidth={2.5}
                color={series.acceptance.color}
              >
                <DashPathEffect intervals={[10, 8]} />
              </Path>
              <Path
                path={drawing.factory}
                style="stroke"
                strokeWidth={2.5}
                color={series.factory.color}
              />
              {data.factory.map((point) => (
                <Circle
                  key={`f-${point.x}`}
                  cx={drawing.px(point.x)}
                  cy={drawing.py(point.y)}
                  r={4.5}
                  color={series.factory.color}
                />
              ))}
              <Path
                path={drawing.test}
                style="stroke"
                strokeWidth={2.5}
                color={series.test.color}
              />
              {data.test.map((point, index) => (
                <Circle
                  key={`t-${index}`}
                  cx={drawing.px(point.x)}
                  cy={drawing.py(point.y)}
                  r={4.5}
                  color={series.test.color}
                />
              ))}
              <Path
                path={drawing.adjusted}
                style="stroke"
                strokeWidth={3}
                color={series.adjusted.color}
              />
              {data.runs
                .slice()
                .sort((a, b) => a.adjustedFlow - b.adjustedFlow)
                .map((run) => (
                  <Circle
                    key={`a-${run.id}`}
                    cx={drawing.px(run.adjustedFlow)}
                    cy={drawing.py(run.adjusted)}
                    r={6.5}
                    color={run.passed === false ? colors['danger-strong'] : series.adjusted.color}
                  />
                ))}
              {picked ? (
                <Circle
                  cx={drawing.px(picked.x)}
                  cy={drawing.py(picked.y)}
                  r={11}
                  style="stroke"
                  strokeWidth={3}
                  color={colors.foreground}
                />
              ) : null}
            </Canvas>
          </Pressable>
          <View pointerEvents="none" className="absolute inset-0">
            {drawing.yTicks.map((tick) => (
              <Text
                key={`y-${tick}`}
                className={`absolute w-12 text-right font-sans text-muted ${tickText}`}
                style={{ left: 0, top: drawing.py(tick) - 8 }}
              >
                {format(tick)}
              </Text>
            ))}
            {drawing.xTicks.map((tick) => (
              <Text
                key={`x-${tick}`}
                className={`absolute w-16 text-center font-sans text-muted ${tickText}`}
                style={{ left: drawing.px(tick) - 32, top: size.height - padding.bottom + 6 }}
              >
                {format(tick)}
              </Text>
            ))}
            <Text
              className="absolute font-sans-medium text-sm text-foreground"
              style={{ left: padding.left, bottom: 0 }}
            >
              Flujo (GPM)
            </Text>
            <Text
              className="absolute font-sans-medium text-sm text-foreground"
              style={{ left: padding.left, top: 0 }}
            >
              Presión neta (PSI)
            </Text>
            {picked ? (
              <View
                className="absolute w-48 gap-0.5 rounded-lg bg-foreground px-3 py-2"
                style={{
                  left: Math.min(Math.max(0, drawing.px(picked.x) - 96), size.width - 192),
                  top:
                    drawing.py(picked.y) > 110
                      ? drawing.py(picked.y) - 104
                      : drawing.py(picked.y) + 18,
                }}
              >
                <PointInfo target={picked} />
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

function Legend() {
  return (
    <View className="flex-row flex-wrap gap-x-6 gap-y-2">
      {Object.entries(series).map(([key, item]) => (
        <View key={key} className="flex-row items-center gap-2">
          <LegendLine color={item.color} dashed={key === 'acceptance'} />
          <Text className="font-sans text-sm text-foreground">{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function ChartDialog({
  title,
  data,
  onClose,
}: {
  title: string;
  data: PumpChartData;
  onClose: () => void;
}) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const { rotated, ...frame } = landscapeFrame(area);

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-canvas p-6">
        <View
          className="flex-1"
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setArea({ width, height });
          }}
        >
          {area.width > 0 ? (
            <View
              className="absolute gap-5 rounded-3xl bg-background p-6"
              style={[frame, { transform: [{ rotate: rotated ? '90deg' : '0deg' }] }]}
            >
              <DialogHeader title={title} onClose={onClose} />
              <ChartPlot data={data} large />
              <Legend />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export function PumpPerformanceChart({ title }: { title: string }) {
  const watched: readonly unknown[] = useWatch<FormValues>({ name: sources });
  const [enlarged, setEnlarged] = useState(false);
  const data = useMemo(
    () => pumpChartData(Object.fromEntries(sources.map((name, index) => [name, watched[index]]))),
    [watched],
  );

  return (
    <View className="gap-4 rounded-xl border border-border bg-background p-5">
      <View className="flex-row items-center gap-4">
        <Text
          accessibilityRole="header"
          className="flex-1 font-sans-semibold text-lg text-foreground"
        >
          {title}
        </Text>
        {data ? (
          <TextAction
            icon="expand-outline"
            label="Ampliar"
            accessibilityLabel="Ampliar la gráfica"
            onPress={() => setEnlarged(true)}
          />
        ) : null}
      </View>
      {!data ? (
        <NoteNode
          tone="info"
          text="Escribe el flujo y la presión nominales en «Datos del equipo», y las lecturas de cada corrida, para ver la gráfica."
        />
      ) : (
        <>
          <ChartPlot data={data} />
          <Legend />
          {data.runs.length > 0 ? (
            <ResultsTable runs={data.runs} />
          ) : (
            <Text className="font-sans text-sm text-muted">
              Llena el flujo, la succión y la descarga de cada corrida en la tabla de desempeño para
              dibujar la curva de la prueba.
            </Text>
          )}
          {data.verdict ? <Verdict verdict={data.verdict} /> : null}
          {enlarged ? (
            <ChartDialog title={title} data={data} onClose={() => setEnlarged(false)} />
          ) : null}
        </>
      )}
    </View>
  );
}
