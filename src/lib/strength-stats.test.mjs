import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStrengthStats, classifyWorkoutSplit } from './strength-stats.mjs';

test('部位自动归类覆盖肩臂、背、胸与恢复综合', () => {
	assert.equal(classifyWorkoutSplit('练肩日（臂）'), 'shoulder');
	assert.equal(classifyWorkoutSplit('随便练练（背）'), 'back');
	assert.equal(classifyWorkoutSplit('练胸日（腿）'), 'chest');
	assert.equal(classifyWorkoutSplit('恢复日'), 'other');
});

test('力量统计正确过滤非力量项并计算连周、周内、时段与热力图', () => {
	const stats = buildStrengthStats([
		{
			id: 1,
			sport_type: 'Run',
			name: '晨间跑步',
			start_date_local: '2026-11-25T08:00:00Z',
			moving_time_s: 1800,
		},
		{
			id: 2,
			sport_type: 'WeightTraining',
			name: '随便练练（背）',
			start_date_local: '2026-11-27T18:10:00Z',
			moving_time_s: 2460,
		},
		{
			id: 3,
			sport_type: 'WeightTraining',
			name: '练胸日',
			start_date_local: '2026-11-21T18:30:00Z',
			moving_time_s: 5400,
		},
		{
			id: 4,
			sport_type: 'Workout',
			name: '恢复日',
			start_date_local: '2026-11-14T09:00:00Z',
			moving_time_s: 3600,
		},
	]);

	assert.equal(stats.summary.totalCount, 3);
	assert.equal(stats.summary.maxConsecutiveWeeks, 3);
	assert.equal(stats.summary.longestSession.minutes, 90);
	assert.equal(stats.summary.longestSession.name, '练胸日');
	assert.equal(stats.peakHourLabel, '18:00');
	assert.equal(stats.peakHourCount, 2);
	assert.deepEqual(stats.years, ['2026']);
	assert.equal(stats.byYear['2026'].monthlyCount[10].value, 3);
	assert.equal(stats.byYear['2026'].heatmapWeeks.length >= 52, true);
});
