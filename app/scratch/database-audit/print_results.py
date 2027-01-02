import json
d=json.load(open('scratch/database-audit/results/results.json',encoding='utf-8'))
print(d['meta'])
for n,res in d['results'].items():
    print('N',n,'sizes',res.get('sizes'))
    for k,v in res.items():
        if isinstance(v,dict) and 'median_s' in v:
            print(f"  {k}: median {v['median_s']*1000:.3f} ms min {v['min_s']*1000:.3f} reps {v['reps']}")
