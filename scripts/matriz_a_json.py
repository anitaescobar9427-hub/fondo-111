# Lee la Matriz_Capital_Holding (recalculada con LibreOffice) y genera local-data/seed.json.
# Uso: soffice --headless --convert-to xlsx --outdir /tmp/out Matriz.xlsx && python3 scripts/matriz_a_json.py /tmp/out/Matriz.xlsx local-data/seed.json
# El JSON con datos NUNCA se sube al repositorio (local-data/ está en .gitignore).
import openpyxl, json, re, sys, datetime
wb=openpyxl.load_workbook(sys.argv[1],data_only=True)
inv=wb['01_Inventario']; bal=wb['Balance Consolidado']; mac=wb['Matriz Asignacion Capital']
def slug(s): 
    import unicodedata
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().strip()
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
invrows={}
for r in inv.iter_rows(min_row=4,values_only=True):
    if r[1]: invrows[slug(r[1].replace('Adminitración','Administracion').replace('San Gabriel','San Gabriel y el Carmelo'))]=r
centros=[]
balmap={r[0]:r for r in bal.iter_rows(min_row=4,values_only=True) if r[0]}
macmap={r[0]:r for r in mac.iter_rows(min_row=4,values_only=True) if r[0]}
KEYS={'Total Ingresos':'ingresos','Total Costos Variables':'costos_variables','Total Gastos Fijos':'gastos_fijos','Total Egresos':'egresos','EBITDA':'ebitda','CAPEX':'capex','SERVICIO DEUDA':'servicio_deuda','Intereses':'intereses','Amortización capital':'amortizacion','IMPUESTOS':'impuestos','FLUJO DE CAJA LIBRE':'flujo_libre','Flujo Acumulado':'flujo_acumulado'}
orden=0
for name,b in balmap.items():
    if name.startswith('TOTAL') or name=='Centro de Costo': continue
    orden+=1
    sid=slug(name); ws=wb[name.strip()] if name.strip() in wb.sheetnames else None
    iv=invrows.get(sid) or invrows.get(slug(name))
    series={}; lineas=[]; balance=[]
    if ws:
        in_ing=False; in_bal=False
        for row in ws.iter_rows(min_row=3):
            lab=row[0].value
            if not isinstance(lab,str): continue
            l=lab.strip()
            vals=[(c.value if isinstance(c.value,(int,float)) else 0) for c in row[1:85]]
            if l.startswith('BALANCE'): in_bal=True; continue
            if in_bal:
                v=row[1].value
                if isinstance(v,(int,float)) and v: balance.append({'concepto':l,'valor':round(v)})
                continue
            if l=='Ingresos operativos': in_ing=True; continue
            if l=='Total Ingresos': in_ing=False
            if in_ing and l not in ('Otros ingresos',) and any(vals):
                lineas.append({'concepto':l,'valores':[round(x) for x in vals]})
            if l in KEYS and KEYS[l] not in series:
                series[KEYS[l]]=[round(x) for x in vals]
    bb=balmap[name]; mm=macmap.get(name,[None]*8)
    centros.append({'id':sid,'nombre':name.strip(),'nivel':bb[1],
      'region':iv[3] if iv else None,'empresa':iv[4] if iv else None,'sector':iv[7] if iv else None,
      'etapa':iv[9] if iv else None,'responsable':iv[10] if iv else None,'tesis':iv[11] if iv else None,
      'activos':round(bb[2] or 0),'pasivos':round(bb[3] or 0),'posicion_neta':round(bb[4] or 0),
      'cobertura':bb[5] if isinstance(bb[5],(int,float)) else None,'semaforo':bb[7],
      'flujo_12m':round(mm[2] or 0),'rol':mm[6],'orden':orden,
      'series':series,'lineas_ingreso':lineas,'balance':balance})
cxp=wb['CxP y Deudas']; deudas=[]
for r in cxp.iter_rows(min_row=4,max_col=14,values_only=True):
    if r[1] and r[1]!='TOTAL' and isinstance(r[4],(int,float)) and r[4]:
        deudas.append({'id':r[0],'centro':slug('Aeropolis' if r[1]=='Zambalú' else r[1]),'tipo':r[2],'acreedor':r[3] or 'Sin nombre ('+(r[2] or '')+')',
          'monto':round(r[4]),'saldo':round(r[5] or r[4]),'tasa_mensual':r[7],'fecha_inicio':r[8].date().isoformat() if isinstance(r[8],datetime.datetime) else None,'plazo':r[9],'notas':r[13]})
meses=[f'{2026+i//12}-{i%12+1:02d}' for i in range(84)]
json.dump({'corte':datetime.date.today().isoformat(),'fuente':'Matriz_Capital_Holding_TRABAJO','meses':meses,'centros':centros,'deudas':deudas},open(sys.argv[2],'w'),ensure_ascii=False)
for c in centros: print(c['id'],c['nivel'],list(c['series'].keys())==list(KEYS.values()) or list(c['series'].keys()), len(c['lineas_ingreso']), sum(c['series'].get('flujo_libre',[0]))//10**6)
print(len(deudas))
