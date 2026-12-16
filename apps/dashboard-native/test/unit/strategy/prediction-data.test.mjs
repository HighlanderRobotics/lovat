import assert from 'node:assert/strict';
import { test } from 'node:test';
import { predictionQuery, readAllianceAnalysis, readMatchPrediction, readPredictedScores } from '../../../src/features/strategy/prediction-data.ts';

test('match and solo alliance queries use their different server parameter names', () => {
  assert.equal(predictionQuery([1, 2, 3, 4, 5, 6], false), 'red1=1&red2=2&red3=3&blue1=4&blue2=5&blue3=6');
  assert.equal(predictionQuery([1, 2, 3], true), 'teamOne=1&teamTwo=2&teamThree=3');
  assert.equal(predictionQuery([1, 2, 3], false), null);
  assert.equal(predictionQuery([1, 2, 3, 1, 5, 6], false), null);
});

test('the documented insufficient-data response cannot be mistaken for an alliance or match', () => {
  for (const missing of [{ error: 'not enough data' }, {}, null, [], { redAlliance: { totalPoints: 10 } }]) {
    assert.equal(readMatchPrediction(missing), undefined);
    assert.equal(readAllianceAnalysis(missing), undefined);
  }
});

test('shared decoding preserves valid zeroes, rejects junk, and rounds only complete scoreboard pairs', () => {
  const fixture = readMatchPrediction({ redWinning: 1.1, blueWinning: 0,
    redAlliance: { totalPoints: 0, teams: [null, { team: 8033, role: 0, fuelScored: 0 }, { team: 8033, role: 4 }] },
    blueAlliance: { totalPoints: 112.7, totalFuelOutputted: 28 } });
  assert.equal(fixture.redWinning, null);
  assert.equal(fixture.blueWinning, 0);
  assert.deepEqual(fixture.redAlliance.teams, [{ team: 8033, role: 0, fuelScored: 0, averagePoints: null }]);
  assert.equal(fixture.blueAlliance.totalFuelOutputted, 28);
  assert.deepEqual(readPredictedScores(fixture), { red: 0, blue: 113 });
  assert.equal(readPredictedScores(readMatchPrediction({ redAlliance: { teams: [] }, blueAlliance: { totalPoints: 0 } })), undefined);
});
