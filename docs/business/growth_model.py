def fee(proc, plan):
    price = 5 if plan=='m' else 49
    if proc=='paddle': return 0.05*price+0.50
    return (0.029+0.005+0.007)*price+0.30   # Stripe + Tax 0.5% + Billing 0.7% (unverified)
for p in ('paddle','stripe'):
    print(p,'monthly',round(fee(p,'m'),3),round(fee(p,'m')/5*100,1),'%  yearly',round(fee(p,'y'),2),round(fee(p,'y')/49*100,1),'%')
# per-user variable (no trial), light/typ/heavy
light=0.001+0.03+0.05; typ=0.008+0.15+0.33; heavy_unc=0.075+1.8+0.66
heavy_cap=0.15*0+0.075+0.50+0.66
mix=(.6,.3,.1)
avg_unc=mix[0]*light+mix[1]*typ+mix[2]*heavy_unc
avg_cap=mix[0]*light+mix[1]*typ+mix[2]*heavy_cap
print('var avg uncapped',round(avg_unc,3),'capped',round(avg_cap,3),'heavy',heavy_unc,heavy_cap)
worst=0.15+0.50+0.66
print('worst user (all allowances) var',worst)
def sim(name,s0,g,gmonths,conv,churn,annual_share,proc,cap=True,months=36,fixed0=90,mkt=0):
    users=0; cash=0; out=[]; s=s0
    for m in range(1,months+1):
        new=s*conv
        users=users*(1-churn)+new
        am=annual_share
        fee_u=(1-am)*fee(proc,'m')+am*fee(proc,'y')/12
        rev_u=(1-am)*5+am*49/12
        var=avg_cap if cap else avg_unc
        trial=s*0.15
        fixed=fixed0+ (users/500)*60   # more db/compute per 500 users (assumption)
        if proc=='stripe': fixed+=100  # tax filing/accounting (assumption)
        rev=users*rev_u; fees=users*fee_u
        prof=rev-fees-users*var-trial-fixed-mkt
        cash+=prof
        out.append((m,users,rev,prof,cash))
        if m<=gmonths: s*=1+g
    r=lambda m:out[m-1]
    for m in (6,12,24,36):
        _,u,rv,pf,c=r(m); print(f'{name:12s}{proc:7s}m{m:2d} users {u:6.0f} rev {rv:7.0f} profit {pf:7.0f} ({pf/rv*100 if rv else 0:4.0f}%) cum {c:8.0f}')
    return out
sc={'pessimistic':(100,0,0,0.04,0.07),'middle':(200,0.05,24,0.07,0.05),'optimistic':(500,0.08,24,0.12,0.03)}
for k,(s0,g,gm,cv,ch) in sc.items():
    for proc in ('paddle','stripe'):
        sim(k,s0,g,gm,cv,ch,0.4,proc)
print('--- no cap, middle'); sim('middle-nocap',200,0.05,24,0.07,0.05,0.4,'paddle',cap=False)
print('--- monthly only vs 40% annual, middle, paddle'); sim('mid-m-only',200,0.05,24,0.07,0.05,0.0,'paddle'); 
# break-even stripe vs paddle
for am in (0,.4,.7):
    d=(1-am)*(fee('paddle','m')-fee('stripe','m'))+am*(fee('paddle','y')-fee('stripe','y'))/12
    print('annual',am,'stripe saves per payer-month',round(d,3),'break-even payers for $100 fixed tax cost',round(100/d) if d>0 else None)
