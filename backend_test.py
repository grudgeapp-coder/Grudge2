#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App - Delete Team Feature
Testing the Delete Team functionality with admin permissions and transfer scenarios
"""

import requests
import json
import sys
from datetime import datetime

# Backend URL from frontend/.env
BACKEND_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

class TestRunner:
    def __init__(self):
        self.test_count = 0
        self.passed_count = 0
        self.failed_count = 0
        self.results = []
        
    def test(self, name, func):
        """Run a test function and track results"""
        self.test_count += 1
        print(f"\n🧪 Test {self.test_count}: {name}")
        try:
            result = func()
            if result:
                print(f"✅ PASSED: {name}")
                self.passed_count += 1
                self.results.append(f"✅ {name}")
                return True
            else:
                print(f"❌ FAILED: {name}")
                self.failed_count += 1
                self.results.append(f"❌ {name}")
                return False
        except Exception as e:
            print(f"❌ ERROR in {name}: {str(e)}")
            self.failed_count += 1
            self.results.append(f"❌ {name} - ERROR: {str(e)}")
            return False
    
    def summary(self):
        """Print test summary"""
        print(f"\n{'='*60}")
        print(f"🎯 DELETE TEAM FEATURE TEST SUMMARY")
        print(f"{'='*60}")
        print(f"Total Tests: {self.test_count}")
        print(f"✅ Passed: {self.passed_count}")
        print(f"❌ Failed: {self.failed_count}")
        print(f"Success Rate: {(self.passed_count/self.test_count*100):.1f}%")
        
        if self.failed_count > 0:
            print(f"\n❌ FAILED TESTS:")
            for result in self.results:
                if result.startswith("❌"):
                    print(f"  {result}")
        
        return self.failed_count == 0

def make_request(method, endpoint, data=None, token=None):
    """Make HTTP request with proper headers"""
    url = f"{BACKEND_URL}{endpoint}"
    headers = {"Content-Type": "application/json"}
    
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    try:
        if method == "GET":
            response = requests.get(url, headers=headers, timeout=30)
        elif method == "POST":
            response = requests.post(url, headers=headers, json=data, timeout=30)
        elif method == "PUT":
            response = requests.put(url, headers=headers, json=data, timeout=30)
        elif method == "DELETE":
            response = requests.delete(url, headers=headers, timeout=30)
        else:
            raise ValueError(f"Unsupported method: {method}")
        
        print(f"🔍 {method} {endpoint} -> {response.status_code}")
        return response
    except requests.exceptions.RequestException as e:
        print(f"❌ Request failed for {method} {endpoint}: {e}")
        return None

def register_user(email, password, name, dupr_rating=4.0):
    """Register a new user and return token"""
    data = {
        "email": email,
        "password": password,
        "name": name,
        "dupr_rating": dupr_rating
    }
    
    response = make_request("POST", "/auth/register", data)
    if response and response.status_code == 200:
        result = response.json()
        return result.get("session_token")
    return None

def create_team(name, token):
    """Create a team and return team data"""
    data = {"name": name}
    response = make_request("POST", "/teams", data, token)
    if response and response.status_code == 200:
        return response.json()
    return None

def join_team_request(invite_code, token):
    """Send join team request"""
    data = {"invite_code": invite_code}
    response = make_request("POST", "/teams/join-request", data, token)
    return response

def get_team_join_requests(team_id, token):
    """Get pending join requests for a team"""
    response = make_request("GET", f"/teams/{team_id}/join-requests", token=token)
    if response and response.status_code == 200:
        return response.json()
    return []

def approve_join_request(team_id, request_id, token):
    """Approve a join request"""
    data = {"action": "approve"}
    response = make_request("POST", f"/teams/{team_id}/join-requests/{request_id}/respond", data, token)
    return response

def make_admin(team_id, user_id, token):
    """Make a user admin of the team"""
    data = {"is_admin": True}
    response = make_request("PUT", f"/teams/{team_id}/members/{user_id}/admin", data, token)
    return response

def leave_team(team_id, token):
    """Leave a team"""
    response = make_request("POST", f"/teams/{team_id}/leave", token=token)
    return response

def delete_team(team_id, token):
    """Delete a team"""
    response = make_request("DELETE", f"/teams/{team_id}", token=token)
    return response

def get_team(team_id, token):
    """Get team details"""
    response = make_request("GET", f"/teams/{team_id}", token=token)
    return response

# Test Functions
def test_user_registration():
    """Test 1: Register two users for testing"""
    timestamp = datetime.now().strftime("%H%M%S")
    
    # Register User1 (will be admin)
    global user1_token, user1_email
    user1_email = f"deletetest1_{timestamp}@test.com"
    user1_token = register_user(user1_email, "password123", "Delete Test User 1", 4.2)
    
    if not user1_token:
        print(f"❌ Failed to register user1: {user1_email}")
        return False
    
    # Register User2 (will join team)
    global user2_token, user2_email, user2_id
    user2_email = f"deletetest2_{timestamp}@test.com"
    user2_token = register_user(user2_email, "password123", "Delete Test User 2", 3.8)
    
    if not user2_token:
        print(f"❌ Failed to register user2: {user2_email}")
        return False
    
    # Get user2's ID for later use
    response = make_request("GET", "/auth/me", token=user2_token)
    if response and response.status_code == 200:
        user2_id = response.json().get("user_id")
    else:
        print("❌ Failed to get user2 ID")
        return False
    
    print(f"✅ Registered User1: {user1_email}")
    print(f"✅ Registered User2: {user2_email} (ID: {user2_id})")
    return True

def test_team_creation():
    """Test 2: User1 creates a team"""
    global team_data
    timestamp = datetime.now().strftime("%H%M%S")
    team_name = f"Delete Test Team {timestamp}"
    
    team_data = create_team(team_name, user1_token)
    if not team_data:
        print(f"❌ Failed to create team: {team_name}")
        return False
    
    print(f"✅ Created team: {team_data['name']} (ID: {team_data['team_id']})")
    print(f"✅ Invite code: {team_data['invite_code']}")
    return True

def test_delete_team_admin_success():
    """Test 3: Delete Team (Admin) - User1 deletes their own team"""
    team_id = team_data['team_id']
    
    # User1 (admin) deletes the team
    response = delete_team(team_id, user1_token)
    
    if not response:
        print("❌ Delete request failed")
        return False
    
    if response.status_code != 200:
        print(f"❌ Delete failed with status {response.status_code}: {response.text}")
        return False
    
    result = response.json()
    if "deleted" not in result.get("message", "").lower():
        print(f"❌ Unexpected delete response: {result}")
        return False
    
    # Verify team is actually deleted
    verify_response = get_team(team_id, user1_token)
    if verify_response and verify_response.status_code != 404:
        print(f"❌ Team still exists after deletion (status: {verify_response.status_code})")
        return False
    
    print(f"✅ Team successfully deleted by admin")
    print(f"✅ Team no longer accessible (404 error as expected)")
    return True

def test_delete_team_non_admin_failure():
    """Test 4: Delete Team (Non-Admin) - User2 tries to delete team they're not admin of"""
    # First create a new team for this test
    timestamp = datetime.now().strftime("%H%M%S")
    team_name = f"Non-Admin Delete Test {timestamp}"
    
    new_team = create_team(team_name, user1_token)
    if not new_team:
        print("❌ Failed to create team for non-admin test")
        return False
    
    team_id = new_team['team_id']
    invite_code = new_team['invite_code']
    
    # User2 joins the team
    join_response = join_team_request(invite_code, user2_token)
    if not join_response or join_response.status_code != 200:
        print(f"❌ User2 failed to send join request: {join_response.status_code if join_response else 'No response'}")
        if join_response:
            print(f"Response: {join_response.text}")
        return False
    
    # User1 approves the join request
    requests_list = get_team_join_requests(team_id, user1_token)
    if not requests_list:
        print("❌ No join requests found")
        return False
    
    request_id = requests_list[0]['request_id']
    approve_response = approve_join_request(team_id, request_id, user1_token)
    if not approve_response or approve_response.status_code != 200:
        print(f"❌ Failed to approve join request: {approve_response.status_code if approve_response else 'No response'}")
        if approve_response:
            print(f"Response: {approve_response.text}")
        return False
    
    print(f"✅ User2 successfully joined team as non-admin member")
    
    # Now User2 (non-admin) tries to delete the team
    print(f"🔍 About to call delete_team with team_id: {team_id}")
    delete_response = delete_team(team_id, user2_token)
    
    print(f"🔍 delete_team returned: {delete_response}")
    print(f"🔍 delete_response type: {type(delete_response)}")
    
    if delete_response is None:
        print("❌ Delete request failed - response is None")
        return False
    
    print(f"🔍 Delete response status: {delete_response.status_code}")
    print(f"🔍 Delete response body: {delete_response.text}")
    
    if delete_response.status_code != 403:
        print(f"❌ Expected 403 Forbidden, got {delete_response.status_code}: {delete_response.text}")
        return False
    
    # Verify team still exists
    verify_response = get_team(team_id, user1_token)
    if not verify_response or verify_response.status_code != 200:
        print("❌ Team was deleted when it shouldn't have been")
        return False
    
    print(f"✅ Non-admin correctly blocked from deleting team (403 Forbidden)")
    print(f"✅ Team still exists after failed delete attempt")
    
    # Clean up - admin deletes the team
    cleanup_response = delete_team(team_id, user1_token)
    if cleanup_response and cleanup_response.status_code == 200:
        print(f"✅ Cleanup: Team deleted by admin")
    
    return True

def test_transfer_admin_and_leave_flow():
    """Test 5: Transfer Admin & Leave Flow"""
    # Create a new team for this test
    timestamp = datetime.now().strftime("%H%M%S")
    team_name = f"Admin Transfer Test {timestamp}"
    
    transfer_team = create_team(team_name, user1_token)
    if not transfer_team:
        print("❌ Failed to create team for admin transfer test")
        return False
    
    team_id = transfer_team['team_id']
    invite_code = transfer_team['invite_code']
    
    print(f"✅ Created team for admin transfer test: {team_name}")
    
    # User2 joins the team
    join_response = join_team_request(invite_code, user2_token)
    if not join_response or join_response.status_code != 200:
        print("❌ User2 failed to send join request")
        return False
    
    # User1 approves the join request
    requests_list = get_team_join_requests(team_id, user1_token)
    if not requests_list:
        print("❌ No join requests found")
        return False
    
    request_id = requests_list[0]['request_id']
    approve_response = approve_join_request(team_id, request_id, user1_token)
    if not approve_response or approve_response.status_code != 200:
        print("❌ Failed to approve join request")
        return False
    
    print(f"✅ User2 successfully joined team")
    
    # User1 makes User2 an admin
    admin_response = make_admin(team_id, user2_id, user1_token)
    if not admin_response or admin_response.status_code != 200:
        print(f"❌ Failed to make User2 admin: {admin_response.status_code if admin_response else 'No response'}")
        return False
    
    print(f"✅ User2 successfully made admin")
    
    # User1 tries to leave the team (should succeed now since there's another admin)
    leave_response = leave_team(team_id, user1_token)
    if not leave_response or leave_response.status_code != 200:
        print(f"❌ User1 failed to leave team: {leave_response.status_code if leave_response else 'No response'}")
        if leave_response:
            print(f"Response: {leave_response.text}")
        return False
    
    print(f"✅ User1 successfully left team after transferring admin")
    
    # Verify User1 can no longer access the team
    verify_response = get_team(team_id, user1_token)
    if verify_response and verify_response.status_code != 403:
        print(f"❌ User1 can still access team after leaving (status: {verify_response.status_code})")
        return False
    
    print(f"✅ User1 correctly blocked from accessing team after leaving (403 Forbidden)")
    
    # Verify User2 (now admin) can still access the team
    user2_verify = get_team(team_id, user2_token)
    if not user2_verify or user2_verify.status_code != 200:
        print(f"❌ User2 cannot access team as admin: {user2_verify.status_code if user2_verify else 'No response'}")
        return False
    
    team_info = user2_verify.json()
    user2_member = next((m for m in team_info.get("members", []) if m["user_id"] == user2_id), None)
    if not user2_member or not user2_member.get("is_admin"):
        print("❌ User2 is not admin in team data")
        return False
    
    print(f"✅ User2 confirmed as admin and can access team")
    
    # Clean up - User2 deletes the team
    cleanup_response = delete_team(team_id, user2_token)
    if cleanup_response and cleanup_response.status_code == 200:
        print(f"✅ Cleanup: Team deleted by User2 (new admin)")
    else:
        print(f"⚠️ Cleanup failed: Could not delete team")
    
    return True

def main():
    """Run all delete team tests"""
    print("🎯 STARTING DELETE TEAM FEATURE TESTING")
    print("=" * 60)
    
    runner = TestRunner()
    
    # Initialize global variables
    global user1_token, user2_token, user1_email, user2_email, user2_id, team_data
    user1_token = user2_token = user1_email = user2_email = user2_id = team_data = None
    
    # Run tests in sequence
    runner.test("User Registration", test_user_registration)
    runner.test("Team Creation", test_team_creation)
    runner.test("Delete Team (Admin Success)", test_delete_team_admin_success)
    runner.test("Delete Team (Non-Admin Blocked)", test_delete_team_non_admin_failure)
    runner.test("Transfer Admin & Leave Flow", test_transfer_admin_and_leave_flow)
    
    # Print summary
    success = runner.summary()
    
    if success:
        print(f"\n🎉 ALL DELETE TEAM TESTS PASSED! 🎉")
        return 0
    else:
        print(f"\n💥 SOME DELETE TEAM TESTS FAILED 💥")
        return 1

if __name__ == "__main__":
    sys.exit(main())