// lines from the robot's Graph.send(...) helper, tag FTCGraph:
// t=12.345;Target RPM=2000.0;Actual RPM=1950.3
export const GRAPH_TAG = 'FTCGraph';

export interface Sample {
    t: number; // robot time in seconds
    values: Record<string, number>;
}

export function parseSample(message: string): Sample | undefined {
    const parts = message.trim().split(';');
    const first = /^t=(-?[\d.eE+-]+)$/.exec(parts[0]);
    if (!first) {
        return undefined;
    }
    const values: Record<string, number> = {};
    for (const part of parts.slice(1)) {
        const eq = part.lastIndexOf('=');
        const name = part.slice(0, eq).trim();
        const value = Number(part.slice(eq + 1));
        // booleans and text can't be graphed, skip them
        if (eq > 0 && name && Number.isFinite(value)) {
            values[name] = value;
        }
    }
    return { t: Number(first[1]), values };
}
