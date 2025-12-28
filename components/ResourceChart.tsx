
import React from 'react';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';
import { ResourceData } from '../types';

interface ResourceChartProps {
  data: ResourceData[];
  dataKey: 'cpu' | 'mem';
  color: string;
}

const ResourceChart: React.FC<ResourceChartProps> = ({ data, dataKey, color }) => {
  return (
    <div className="h-8 w-24">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <YAxis hide domain={[0, 100]} />
          <Line 
            type="monotone" 
            dataKey={dataKey} 
            stroke={color} 
            strokeWidth={1.5} 
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ResourceChart;
