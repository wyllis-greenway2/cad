# Yearly cash flow for the three "payers at month 36" cases (docs/business/growth_and_cashflow.md). Plain arithmetic, by hand.
# Every input is an assumption. Cash basis: a yearly plan pays $49 up front and again at each renewal.
VAR=0.319                       # variable cost per payer-month (capped base)
def fee(price): return 0.05*price+0.50      # Paddle
MONTHLY={}
def run(name,s0,g,gm,conv,churn,ys=0.4,months=36,launch=10000):
    s=s0; m_users=0.0; y_cohorts=[]; cash=-launch; rows=[]; yr=dict(rev=0,costs=0,net=0)
    surv12=(1-churn)**12
    for m in range(1,months+1):
        new=s*conv
        new_m=new*(1-ys); new_y=new*ys
        m_users=m_users*(1-churn)+new_m
        y_cohorts.append(new_y)
        # active yearly payers: cohorts of the last 12 months, decayed by monthly churn only at renewal (cash basis simplification)
        y_active=sum(c*(1-churn)**(m-1-i) for i,c in enumerate(y_cohorts) if m-1-i<12)
        renew=y_cohorts[m-13]*surv12 if m-13>=0 else 0
        renew+= (y_cohorts[m-25]*surv12**2 if m-25>=0 else 0)
        cash_in=m_users*5+(new_y+renew)*49
        fees=m_users*fee(5)+(new_y+renew)*fee(49)
        users=m_users+y_active
        fixed=90+users/500*60
        var=users*VAR+s*0.15
        net=cash_in-fees-var-fixed
        cash+=net
        MONTHLY.setdefault(name,[]).append((m,users,cash_in,fees+var+fixed,net,cash))
        yr['rev']+=cash_in; yr['costs']+=fees+var+fixed; yr['net']+=net
        if m%12==0:
            rows.append((m//12,users,yr['rev'],yr['costs'],yr['net'],cash)); yr=dict(rev=0,costs=0,net=0)
        if m<=gm: s*=1+g
    print(name)
    for y,u,r,c,n,cu in rows: print(f'  year {y}: payers at end {u:6.0f}  cash in ${r:9.0f}  costs ${c:8.0f}  net ${n:9.0f} ({n/r*100:3.0f}%)  cumulative after ${launch:,} start-up ${cu:9.0f}')
run('Little marketing (about 100 payers at month 36)',105,0,0,0.07,0.05)
run('Steady channel (about 1,000)',300,0.06,24,0.07,0.05)
run('Breakout (about 10,000)',1250,0.10,24,0.07,0.05)

if __name__=='__main__':
    import sys
    if 'monthly' in sys.argv:
        for name,rows in MONTHLY.items():
            print(name); print('month payers cash_in costs net cumulative')
            for m,u,ci,co,n,cu in rows: print(f'{m:5d} {u:6.0f} {ci:8.0f} {co:7.0f} {n:8.0f} {cu:10.0f}')
