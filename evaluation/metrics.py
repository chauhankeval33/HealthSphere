import math

def retrieval(ids, relevant):
    ranks = [i for i, x in enumerate(ids[:5], 1) if x in relevant]
    return {'hit_at_5': int(bool(ranks)), 'rr_at_5': 1/min(ranks) if ranks else 0, 'recall_at_5': len(set(ids[:5]) & set(relevant))/len(relevant)}

def mean(values):
    return sum(values)/len(values) if values else None

def p95(values):
    return sorted(values)[math.ceil(.95*len(values))-1] if values else None
