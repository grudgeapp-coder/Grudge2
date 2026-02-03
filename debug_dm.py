#!/usr/bin/env python3
"""
Simple test to debug DM endpoints
"""

import requests
import json
import time

BASE_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

# Register a test user with unique email
timestamp = str(int(time.time()))
response = requests.post(f"{BASE_URL}/auth/register", json={
    "email": f"debug.user.{timestamp}@test.com",
    "password": "password123",
    "name": "Debug User"
})

if response.status_code == 200:
    user_data = response.json()
    token = user_data.get("session_token")
    user_id = user_data.get("user_id")
    
    print(f"User registered: {user_id}")
    
    # Test DM endpoint
    headers = {"Authorization": f"Bearer {token}"}
    
    # Try to get DM with a fake user ID
    dm_response = requests.get(f"{BASE_URL}/chats/dm/fake_user_id", headers=headers)
    print(f"DM endpoint response: {dm_response.status_code} - {dm_response.text}")
    
    # Try DM list
    list_response = requests.get(f"{BASE_URL}/chats/dm/list", headers=headers)
    print(f"DM list response: {list_response.status_code} - {list_response.text}")
    
else:
    print(f"Registration failed: {response.status_code} - {response.text}")