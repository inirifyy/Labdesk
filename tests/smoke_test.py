"""Integration test for a disposable LabDesk DEMO database. Leaves a test loan record."""
import datetime
import http.cookiejar
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost/LabDesk/').rstrip('/') + '/'
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
csrf = ''

def call(action, body=None, expect=200):
    url = base + 'api.php?' + urllib.parse.urlencode({'action': action})
    headers = {}
    payload = None
    if body is not None:
        payload = json.dumps(body).encode()
        headers = {'Content-Type': 'application/json', 'X-CSRF-Token': csrf}
    request = urllib.request.Request(url, data=payload, headers=headers)
    try:
        response = client.open(request, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        content = json.loads(response.read())
        assert response.code == expect, (action, response.code, expect, content)
    print('PASS:', action, expect)
    return content

session = call('session')
csrf = session['csrf']
call('dashboard', expect=401)
call('login', {'username': 'admin', 'password': 'wrong'}, expect=401)
session = call('login', {'username': 'admin', 'password': 'Labdesk123!'})
csrf = session['csrf']
today = session['today']
due = (datetime.date.fromisoformat(today) + datetime.timedelta(days=7)).isoformat()

code = 'TEST-' + uuid.uuid4().hex[:8].upper()
fields = {'code':code, 'name':'API test sensor', 'category':'Sensor',
          'total_qty':5, 'location':'Test cabinet', 'notes':'Automated demo test'}
call('equipment-create', fields, 201)
call('equipment-create', fields, 409)
def inventory():
    return next(item for item in call('dashboard')['equipment'] if item['code']==code)
item_id = int(inventory()['id'])
assert int(inventory()['available']) == 5
fields['id'] = item_id
fields['total_qty'] = 6
call('equipment-update', fields)
loan = {'equipment_id':item_id, 'borrower':'Demo test borrower', 'quantity':7, 'due_date':due, 'purpose':'Smoke test'}
call('loan-create', loan, 409)
loan['quantity'] = 4
call('loan-create', loan, 201)
assert int(inventory()['available']) == 2
fields['total_qty'] = 3
call('equipment-update', fields, 409)
record = next(x for x in call('dashboard')['loans'] if int(x['equipment_id'])==item_id and x['status']=='active')
call('loan-return', {'id':int(record['id'])})
assert int(inventory()['available']) == 6
call('loan-return', {'id':int(record['id'])}, 409)
call('equipment-delete', {'id':item_id}, 409)
fields.pop('id')
fields['code'] = 'DEL-' + uuid.uuid4().hex[:8].upper()
fields['total_qty'] = 1
call('equipment-create', fields, 201)
unused = next(x for x in call('dashboard')['equipment'] if x['code']==fields['code'])
call('equipment-delete', {'id':int(unused['id'])})
assert all(x['code']!=fields['code'] for x in call('dashboard')['equipment'])
call('logout', {})
call('dashboard', expect=401)
print('ALL INTEGRATION TESTS PASSED')
