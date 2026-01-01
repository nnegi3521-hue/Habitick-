import React from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  CartesianGrid,
  Cell,
  PieChart,
  Pie
} from 'recharts';

interface ChartProps {
  data: any[];
  color?: string;
}

export const WeeklyBarChart: React.FC<ChartProps> = ({ data, color = "#22c55e" }) => {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
        <XAxis 
            dataKey="name" 
            tick={{fontSize: 12, fill: '#94a3b8'}} 
            axisLine={false} 
            tickLine={false} 
        />
        <YAxis hide />
        <Tooltip 
            cursor={{fill: 'transparent'}}
            contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
        />
        <Bar dataKey="value" radius={[4, 4, 4, 4]}>
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.value === 100 ? color : '#cbd5e1'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
};

export const ConsistencyLineChart: React.FC<ChartProps> = ({ data, color = "#6366f1" }) => {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{fontSize: 12, fill: '#94a3b8'}} axisLine={false} tickLine={false} />
        <YAxis tick={{fontSize: 12, fill: '#94a3b8'}} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{borderRadius: '8px', border: 'none'}}/>
        <Line 
            type="monotone" 
            dataKey="value" 
            stroke={color} 
            strokeWidth={3} 
            dot={{r: 4, fill: color, strokeWidth: 2, stroke: '#fff'}} 
            activeDot={{r: 6}}
        />
      </LineChart>
    </ResponsiveContainer>
  );
};

export const CompletionPieChart: React.FC<{ completed: number, missed: number }> = ({ completed, missed }) => {
    const data = [
        { name: 'Completed', value: completed },
        { name: 'Missed', value: missed },
    ];
    const COLORS = ['#22c55e', '#ef4444'];

    return (
        <ResponsiveContainer width="100%" height={200}>
            <PieChart>
                <Pie
                    data={data}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                >
                    {data.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip />
            </PieChart>
        </ResponsiveContainer>
    );
}
