// Generated from the existing stableMergeLab.run and sequenceText (AlgoVerse commit 34911a9).
const sequenceText = (values) => values.join("、") || "空";
export function runStableMerge({ stableMergeKeys }) {
    const seed = stableMergeKeys.map((key, index) => ({ key, id: index + 1 }));
    const lanes = [[...seed], [...seed]];
    const steps = [];
    const n = seed.length;
    for (let width = 1; width < n; width *= 2) {
        for (let start = 0; start + width < n; start += width * 2) {
            const mid = start + width;
            const end = Math.min(mid + width, n);
            const mergedIds = lanes.map((lane, group) => {
                const left = lane.slice(start, mid);
                const right = lane.slice(mid, end);
                let i = 0;
                let j = 0;
                const merged = [];
                while (i < left.length && j < right.length) {
                    const diff = left[i].key - right[j].key;
                    merged.push(diff < 0 || (diff === 0 && group === 0) ? left[i++] : right[j++]);
                }
                merged.push(...left.slice(i), ...right.slice(j));
                lane.splice(start, merged.length, ...merged);
                return sequenceText(merged.map(({ id }) => id));
            });
            steps.push([width, `[${start}, ${end})`, mergedIds[0], mergedIds[1]]);
        }
    }
    const [stable, right] = lanes;
    const inversions = (lane) => lane.reduce((sum, row, i) => sum + lane.slice(i + 1).filter((item) => item.key === row.key && item.id < row.id).length, 0);
    const keys = sequenceText(stable.map(({ key }) => key));
    return { steps, metrics: { mergeStableIds: sequenceText(stable.map(({ id }) => id)), mergeRightIds: sequenceText(right.map(({ id }) => id)),
            mergeRightReversed: inversions(right), mergeStableReversed: inversions(stable), mergeSortedKeys: keys }, report: {
            conclusion: `左优先保留同键顺序。右优先颠倒 ${inversions(right)} 对。`,
            detail: `共排序 ${n} 项。两组的键都为 ${keys}。左优先逆序同键为 ${inversions(stable)} 对。右优先为 ${inversions(right)} 对。回放保留每项编号。`,
            explanation: "归并逐次比较两侧首项。左段原本在右段之前。平局先取左，可保留原顺序。取右仍能排好键。编号能看出是否稳定。",
            suggestion: "只改一个重复键。检查逆序对数。再把所有键设成相同。",
        } };
}
