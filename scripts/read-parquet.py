#!/usr/bin/env python3
"""Read a parquet OHLCV file and emit JSON to stdout.

Usage: python3 read-parquet.py /path/to/TICKER_1d.parquet

Output is a JSON array of {date, open, high, low, close, volume} sorted by date.
"""
import json
import sys

import pandas as pd

path = sys.argv[1]
df = pd.read_parquet(path)

# Normalise: the index is Date (datetime), columns are Open/High/Low/Close/Volume
if df.index.name and df.index.name.lower() == 'date':
    df = df.reset_index()

# Lowercase column names for consistency
df.columns = [c.lower() for c in df.columns]
df = df.sort_values('date')

# Convert to records
records = []
for _, row in df.iterrows():
    records.append({
        'date': pd.Timestamp(row['date']).strftime('%Y-%m-%d'),
        'open': float(row['open']),
        'high': float(row['high']),
        'low': float(row['low']),
        'close': float(row['close']),
        'volume': int(row.get('volume', 0)),
    })

json.dump(records, sys.stdout)
