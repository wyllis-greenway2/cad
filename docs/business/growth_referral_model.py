# Referral and affiliate effect on the "steady channel" case. Plain arithmetic, by hand; every input is an assumption.
# ACCRUAL basis (not the cash basis of cashflow_by_year.py), so its baseline differs a little (1,169 payers at month 36, not 1,014).
VAR=0.319
def fee(p): return 0.05*p+0.50
def sim(s0,g,gm,conv,churn,k,comm,ref_credit,ys=0.4,months=36,launch=10000):
    s=s0;u=0;cash=-launch;out={}
    for m in range(1,months+1):
        organic=s*conv
        referred=u*k/12                 # new payers brought by existing payers (k a payer-year)
        u=u*(1-churn)+organic+referred
        rev_u=(1-ys)*5+ys*49/12; fee_u=(1-ys)*fee(5)+ys*fee(49)/12
        rev=u*rev_u
        ref_share=referred/(organic+referred) if organic+referred else 0
        commission=rev*ref_share*comm   # recurring commission on referred payers' revenue (approximation)
        credit=referred*5*ref_credit    # a free month for the new payer: forgone revenue
        prof=u*(rev_u-fee_u-VAR)-s*0.15-(90+u/500*60)-commission-credit
        cash+=prof
        if m in (12,24,36): out[m]=(round(u),round(prof),round(cash))
        if m<=gm: s*=1+g
    return out
if __name__=='__main__':
    print('steady channel: 300 starts +6%/mo for 24 months, 7% conversion, 5% churn')
    for name,k,comm,cr in [('none',0,0,0),('credit k=0.15',0.15,0,1),('credit k=0.3',0.3,0,1),('affiliate 25% recurring k=0.3',0.3,0.25,0),('credit+affiliate k=0.5',0.5,0.25,1)]:
        print(name,sim(300,0.06,24,0.07,0.05,k,comm,cr))
    print('little marketing: 105 starts flat')
    for name,k,comm,cr in [('none',0,0,0),('credit k=0.3',0.3,0,1),('credit k=0.5',0.5,0,1)]:
        print(name,sim(105,0,0,0.07,0.05,k,comm,cr))
