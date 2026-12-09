import { BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api.js';

const PIE_COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#64748B'];

export function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getFullAnalytics()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-300">
          Computing live MongoDB analytics...
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-rose-300">
          Failed to load analytics.
        </div>
      </div>
    );
  }

  const { summary, categories, monthlyReports, confidenceDistribution } = data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
          <BarChart3 className="h-7 w-7 text-blue-400" /> Platform Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Real-time metrics aggregated directly from MongoDB collections across reports, matches, and recoveries.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total Lost Items', value: summary.totalLost, tone: 'text-blue-300' },
          { label: 'Total Found Items', value: summary.totalFound, tone: 'text-violet-300' },
          { label: 'Matching Success Rate', value: `${summary.matchingSuccessRate}%`, tone: 'text-cyan-300' },
          { label: 'Recovery Success Rate', value: `${summary.recoverySuccessRate}%`, tone: 'text-emerald-300' },
          { label: 'Avg Recovery Time', value: `${summary.averageRecoveryHours} hrs`, tone: 'text-amber-300' },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-card rounded-2xl p-5">
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className={`font-display mt-2 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Most Frequently Lost Categories */}
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-display mb-4 text-lg font-bold text-white">
            Lost vs Found by Category
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="category" stroke="#94A3B8" fontSize={10} angle={-18} textAnchor="end" height={55} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '0.75rem',
                    color: '#F8FAFC',
                  }}
                />
                <Legend />
                <Bar dataKey="lost" name="Lost Items" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="found" name="Found Items" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Match Confidence Distribution */}
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-display mb-4 text-lg font-bold text-white">
            Match Confidence Distribution
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={confidenceDistribution}
                  dataKey="count"
                  nameKey="classification"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={4}
                >
                  {confidenceDistribution.map((entry, idx) => (
                    <Cell key={entry.classification} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '0.75rem',
                    color: '#F8FAFC',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Monthly Reports Trend */}
      <section className="glass-card rounded-2xl p-6">
        <h2 className="font-display mb-4 text-lg font-bold text-white">Monthly Reports Trend</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyReports}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: '1px solid #334155',
                  borderRadius: '0.75rem',
                  color: '#F8FAFC',
                }}
              />
              <Legend />
              <Area
                type="monotone"
                dataKey="lost"
                name="Lost Reports"
                stroke="#3B82F6"
                fill="#3B82F6"
                fillOpacity={0.25}
              />
              <Area
                type="monotone"
                dataKey="found"
                name="Found Reports"
                stroke="#8B5CF6"
                fill="#8B5CF6"
                fillOpacity={0.25}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
