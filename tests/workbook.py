"""Read formulas and cached values separately. Run after installing openpyxl."""
from pathlib import Path
from openpyxl import load_workbook
p=Path(__file__).resolve().parents[1]/'docs/Estimate.xlsx'
formula=load_workbook(p,data_only=False)
cached=load_workbook(p,data_only=True)
assert cached.sheetnames==['Estimate','Trace','Basis']
assert formula['Estimate']['I7'].value=='=ROUND(SUM(I2:I6),2)'
assert cached['Estimate']['I7'].value==435.60
assert cached['Estimate']['G2'].value==246.40
assert [r[0] for r in cached['Estimate'].iter_rows(min_row=2,max_row=6,values_only=True)]==['Terrace','Screen','Benches','Storage','Planter']
assert cached['Trace'].max_row==19
assert [s[2] for s in cached['Trace'].iter_rows(min_row=2,max_row=3,values_only=True)]==['A1','A1']
print('Workbook formulas, five layers, 18 traced entities and net amount verified.')

