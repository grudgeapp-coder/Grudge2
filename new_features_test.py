#!/usr/bin/env python3
"""
Test script for NEW backend API endpoints:
1. DUPR Rating functionality
2. Direct Message (DM) chat system
3. Users list for DM selection
4. Practice attendee chat system

All endpoints require Bearer token authentication.
"""

import requests
import json
import sys
import time
from datetime import datetime, timedelta

# Backend URL from frontend .env
BASE_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

class TestRunner:
    def __init__(self):
        self.session = requests.Session()
        self.test_results = []
        self.users = {}
        self.teams = {}
        self.practices = {}
        self.timestamp = str(int(time.time()))
        
    def log_test(self, test_name, success, details=""):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name}")
        if details:
            print(f"   Details: {details}")
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details
        })
        
    def register_user(self, email, password, name, dupr_rating=None):
        """Register a new user with optional DUPR rating"""
        data = {
            "email": email,
            "password": password,
            "name": name
        }
        if dupr_rating is not None:
            data["dupr_rating"] = dupr_rating
            
        response = self.session.post(f"{BASE_URL}/auth/register", json=data)
        return response
        
    def login_user(self, email, password):
        """Login user and return token"""
        response = self.session.post(f"{BASE_URL}/auth/login", json={
            "email": email,
            "password": password
        })
        if response.status_code == 200:
            return response.json().get("session_token")
        return None
        
    def set_auth_header(self, token):
        """Set authorization header"""
        self.session.headers.update({"Authorization": f"Bearer {token}"})
        
    def create_team(self, name):
        """Create a team"""
        response = self.session.post(f"{BASE_URL}/teams", json={"name": name})
        return response
        
    def join_team_request(self, invite_code):
        """Request to join team"""
        response = self.session.post(f"{BASE_URL}/teams/join-request", json={
            "invite_code": invite_code
        })
        return response
        
    def approve_join_request(self, team_id, request_id):
        """Approve join request"""
        response = self.session.post(f"{BASE_URL}/teams/{team_id}/join-requests/{request_id}/respond", json={
            "action": "approve"
        })
        return response
        
    def create_practice(self, team_id, date, time, location):
        """Create a practice"""
        response = self.session.post(f"{BASE_URL}/teams/{team_id}/practices", json={
            "date": date,
            "time": time,
            "location": location
        })
        return response
        
    def rsvp_practice(self, practice_id, status):
        """RSVP to practice"""
        response = self.session.post(f"{BASE_URL}/practices/{practice_id}/rsvp", json={
            "status": status
        })
        return response

    def test_dupr_rating_registration(self):
        """Test 1: Register user with DUPR rating"""
        print("\n=== Testing DUPR Rating Registration ===")
        
        # Test registration with DUPR rating
        response = self.register_user(
            email=f"alice.dupr.{self.timestamp}@test.com",
            password="password123",
            name="Alice DUPR Player",
            dupr_rating=4.5
        )
        
        if response.status_code == 200:
            user_data = response.json()
            # Store user data regardless, we'll check DUPR via profile endpoint
            self.users["alice_dupr"] = {
                "email": f"alice.dupr.{self.timestamp}@test.com",
                "token": user_data.get("session_token"),
                "user_id": user_data.get("user_id"),
                "name": "Alice DUPR Player"
            }
            
            # Check if DUPR is stored by getting profile
            self.set_auth_header(user_data.get("session_token"))
            profile_response = self.session.get(f"{BASE_URL}/auth/me")
            
            if profile_response.status_code == 200:
                profile_data = profile_response.json()
                if profile_data.get("dupr_rating") == 4.5:
                    self.log_test("User registration with DUPR rating", True, f"User registered with DUPR: {profile_data.get('dupr_rating')}")
                else:
                    self.log_test("User registration with DUPR rating", False, f"DUPR not stored correctly: {profile_data}")
            else:
                self.log_test("User registration with DUPR rating", False, f"Could not verify DUPR via profile: {profile_response.status_code}")
        else:
            self.log_test("User registration with DUPR rating", False, f"Registration failed: {response.status_code} - {response.text}")

    def test_dupr_profile_update(self):
        """Test 2: Update DUPR rating via profile"""
        print("\n=== Testing DUPR Profile Update ===")
        
        if "alice_dupr" not in self.users:
            self.log_test("DUPR profile update", False, "Alice user not available for testing")
            return
            
        # Set auth header
        self.set_auth_header(self.users["alice_dupr"]["token"])
        
        # Update DUPR rating
        response = self.session.put(f"{BASE_URL}/auth/profile", json={
            "dupr_rating": 5.0
        })
        
        if response.status_code == 200:
            profile_data = response.json()
            if profile_data.get("dupr_rating") == 5.0:
                self.log_test("DUPR profile update", True, f"DUPR updated to 5.0: {profile_data}")
            else:
                self.log_test("DUPR profile update", False, f"DUPR not updated correctly: {profile_data}")
        else:
            self.log_test("DUPR profile update", False, f"Profile update failed: {response.status_code} - {response.text}")

    def test_dm_system_setup(self):
        """Test 3: Setup users and team for DM testing"""
        print("\n=== Setting up DM System Test ===")
        
        # Register User B
        response = self.register_user(
            email=f"bob.dm.{self.timestamp}@test.com",
            password="password123",
            name="Bob DM User",
            dupr_rating=3.8
        )
        
        if response.status_code == 200:
            user_data = response.json()
            self.users["bob_dm"] = {
                "email": f"bob.dm.{self.timestamp}@test.com",
                "token": user_data.get("session_token"),
                "user_id": user_data.get("user_id"),
                "name": "Bob DM User"
            }
            self.log_test("Register User B for DM", True, f"Bob registered: {user_data.get('user_id')}")
        else:
            self.log_test("Register User B for DM", False, f"Registration failed: {response.status_code}")
            return
            
        # Alice creates a team
        self.set_auth_header(self.users["alice_dupr"]["token"])
        response = self.create_team("DM Test Team")
        
        if response.status_code == 200:
            team_data = response.json()
            self.teams["dm_team"] = {
                "team_id": team_data.get("team_id"),
                "name": team_data.get("name"),
                "invite_code": team_data.get("invite_code")
            }
            self.log_test("Create team for DM testing", True, f"Team created: {team_data.get('team_id')}")
        else:
            self.log_test("Create team for DM testing", False, f"Team creation failed: {response.status_code}")
            return
            
        # Bob requests to join the team
        self.set_auth_header(self.users["bob_dm"]["token"])
        response = self.join_team_request(self.teams["dm_team"]["invite_code"])
        
        if response.status_code == 200:
            self.log_test("Bob requests to join team", True, "Join request sent")
        else:
            self.log_test("Bob requests to join team", False, f"Join request failed: {response.status_code}")
            return
            
        # Alice approves Bob's request
        self.set_auth_header(self.users["alice_dupr"]["token"])
        
        # Get pending requests
        response = self.session.get(f"{BASE_URL}/teams/{self.teams['dm_team']['team_id']}/join-requests")
        if response.status_code == 200:
            requests_data = response.json()
            if requests_data:
                request_id = requests_data[0]["request_id"]
                
                # Approve the request
                response = self.approve_join_request(self.teams["dm_team"]["team_id"], request_id)
                if response.status_code == 200:
                    self.log_test("Alice approves Bob's join request", True, "Request approved")
                else:
                    self.log_test("Alice approves Bob's join request", False, f"Approval failed: {response.status_code}")
            else:
                self.log_test("Alice approves Bob's join request", False, "No pending requests found")
        else:
            self.log_test("Alice approves Bob's join request", False, f"Failed to get requests: {response.status_code}")

    def test_dm_chat_functionality(self):
        """Test 4: Direct Message chat functionality"""
        print("\n=== Testing DM Chat Functionality ===")
        
        if "alice_dupr" not in self.users or "bob_dm" not in self.users:
            self.log_test("DM chat functionality", False, "Required users not available")
            return
            
        # Alice gets DM chat with Bob
        self.set_auth_header(self.users["alice_dupr"]["token"])
        bob_user_id = self.users["bob_dm"]["user_id"]
        
        response = self.session.get(f"{BASE_URL}/chats/dm/{bob_user_id}")
        
        if response.status_code == 200:
            chat_data = response.json()
            self.log_test("Get DM chat between Alice and Bob", True, f"Chat created: {chat_data.get('chat_id')}")
            
            # Alice sends DM to Bob
            response = self.session.post(f"{BASE_URL}/chats/dm/{bob_user_id}/messages", json={
                "content": "Hello Bob! This is a direct message test."
            })
            
            if response.status_code == 200:
                message_data = response.json()
                self.log_test("Alice sends DM to Bob", True, f"Message sent: {message_data.get('message_id')}")
                
                # Verify message appears in chat
                response = self.session.get(f"{BASE_URL}/chats/dm/{bob_user_id}")
                if response.status_code == 200:
                    updated_chat = response.json()
                    messages = updated_chat.get("messages", [])
                    if messages and messages[-1]["content"] == "Hello Bob! This is a direct message test.":
                        self.log_test("Verify message appears in DM chat", True, "Message found in chat")
                    else:
                        self.log_test("Verify message appears in DM chat", False, f"Message not found: {messages}")
                else:
                    self.log_test("Verify message appears in DM chat", False, f"Failed to get chat: {response.status_code}")
            else:
                self.log_test("Alice sends DM to Bob", False, f"Message send failed: {response.status_code}")
        else:
            self.log_test("Get DM chat between Alice and Bob", False, f"DM chat creation failed: {response.status_code}")

    def test_dm_conversation_list(self):
        """Test 5: Get DM conversation list"""
        print("\n=== Testing DM Conversation List ===")
        
        if "alice_dupr" not in self.users:
            self.log_test("DM conversation list", False, "Alice user not available")
            return
            
        self.set_auth_header(self.users["alice_dupr"]["token"])
        
        response = self.session.get(f"{BASE_URL}/chats/dm-list")
        
        if response.status_code == 200:
            conversations = response.json()
            if isinstance(conversations, list):
                self.log_test("Get DM conversation list", True, f"Found {len(conversations)} conversations")
            else:
                self.log_test("Get DM conversation list", False, f"Invalid response format: {conversations}")
        else:
            self.log_test("Get DM conversation list", False, f"Request failed: {response.status_code}")

    def test_team_users_for_dm(self):
        """Test 6: Get team users for DM selection"""
        print("\n=== Testing Team Users for DM ===")
        
        if "alice_dupr" not in self.users or "dm_team" not in self.teams:
            self.log_test("Team users for DM", False, "Required data not available")
            return
            
        self.set_auth_header(self.users["alice_dupr"]["token"])
        team_id = self.teams["dm_team"]["team_id"]
        
        response = self.session.get(f"{BASE_URL}/users/team/{team_id}")
        
        if response.status_code == 200:
            users = response.json()
            if isinstance(users, list):
                # Should return Bob but not Alice (current user)
                user_names = [u.get("name") for u in users]
                if "Bob DM User" in user_names and "Alice DUPR Player" not in user_names:
                    self.log_test("Get team users for DM", True, f"Correct users returned: {user_names}")
                else:
                    self.log_test("Get team users for DM", False, f"Incorrect users: {user_names}")
            else:
                self.log_test("Get team users for DM", False, f"Invalid response format: {users}")
        else:
            self.log_test("Get team users for DM", False, f"Request failed: {response.status_code}")

    def test_practice_attendee_chat_setup(self):
        """Test 7: Setup practice and RSVP for attendee chat testing"""
        print("\n=== Setting up Practice Attendee Chat Test ===")
        
        if "alice_dupr" not in self.users or "dm_team" not in self.teams:
            self.log_test("Practice attendee chat setup", False, "Required data not available")
            return
            
        # Alice creates a practice
        self.set_auth_header(self.users["alice_dupr"]["token"])
        team_id = self.teams["dm_team"]["team_id"]
        
        # Create practice for tomorrow
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        
        response = self.create_practice(team_id, tomorrow, "18:00", "Community Center Court 1")
        
        if response.status_code == 200:
            practice_data = response.json()
            self.practices["test_practice"] = {
                "practice_id": practice_data.get("practice_id"),
                "team_id": team_id,
                "date": tomorrow,
                "time": "18:00"
            }
            self.log_test("Create practice for attendee chat", True, f"Practice created: {practice_data.get('practice_id')}")
            
            # Alice RSVPs as going
            response = self.rsvp_practice(practice_data.get("practice_id"), "going")
            if response.status_code == 200:
                self.log_test("Alice RSVPs as going", True, "RSVP successful")
                
                # Bob also RSVPs as going
                self.set_auth_header(self.users["bob_dm"]["token"])
                response = self.rsvp_practice(practice_data.get("practice_id"), "going")
                if response.status_code == 200:
                    self.log_test("Bob RSVPs as going", True, "RSVP successful")
                else:
                    self.log_test("Bob RSVPs as going", False, f"RSVP failed: {response.status_code}")
            else:
                self.log_test("Alice RSVPs as going", False, f"RSVP failed: {response.status_code}")
        else:
            self.log_test("Create practice for attendee chat", False, f"Practice creation failed: {response.status_code}")

    def test_practice_attendee_chat(self):
        """Test 8: Practice attendee chat functionality"""
        print("\n=== Testing Practice Attendee Chat ===")
        
        if "test_practice" not in self.practices:
            self.log_test("Practice attendee chat", False, "Test practice not available")
            return
            
        practice_id = self.practices["test_practice"]["practice_id"]
        
        # Alice gets practice attendee chat
        self.set_auth_header(self.users["alice_dupr"]["token"])
        
        response = self.session.get(f"{BASE_URL}/chats/practice/{practice_id}/attendees")
        
        if response.status_code == 200:
            chat_data = response.json()
            self.log_test("Get practice attendee chat", True, f"Chat accessed: {chat_data.get('chat_id')}")
            
            # Alice sends message to attendee chat
            response = self.session.post(f"{BASE_URL}/chats/practice/{practice_id}/attendees/messages", json={
                "content": "Who's bringing balls to practice?"
            })
            
            if response.status_code == 200:
                message_data = response.json()
                self.log_test("Send message to practice attendee chat", True, f"Message sent: {message_data.get('message_id')}")
                
                # Bob (also attending) should be able to access the chat
                self.set_auth_header(self.users["bob_dm"]["token"])
                response = self.session.get(f"{BASE_URL}/chats/practice/{practice_id}/attendees")
                
                if response.status_code == 200:
                    bob_chat = response.json()
                    messages = bob_chat.get("messages", [])
                    if messages and any(m["content"] == "Who's bringing balls to practice?" for m in messages):
                        self.log_test("Bob can access practice attendee chat", True, "Bob can see Alice's message")
                    else:
                        self.log_test("Bob can access practice attendee chat", False, f"Message not found: {messages}")
                else:
                    self.log_test("Bob can access practice attendee chat", False, f"Bob cannot access chat: {response.status_code}")
            else:
                self.log_test("Send message to practice attendee chat", False, f"Message send failed: {response.status_code}")
        else:
            self.log_test("Get practice attendee chat", False, f"Chat access failed: {response.status_code}")

    def test_dupr_in_team_data(self):
        """Test 9: Verify DUPR is included in team member data"""
        print("\n=== Testing DUPR in Team Member Data ===")
        
        if "alice_dupr" not in self.users or "dm_team" not in self.teams:
            self.log_test("DUPR in team member data", False, "Required data not available")
            return
            
        self.set_auth_header(self.users["alice_dupr"]["token"])
        team_id = self.teams["dm_team"]["team_id"]
        
        response = self.session.get(f"{BASE_URL}/teams/{team_id}")
        
        if response.status_code == 200:
            team_data = response.json()
            members = team_data.get("members", [])
            
            # Check if Alice's DUPR rating is included
            alice_member = next((m for m in members if m["name"] == "Alice DUPR Player"), None)
            if alice_member and "dupr_rating" in alice_member:
                self.log_test("DUPR in team member data", True, f"Alice's DUPR: {alice_member['dupr_rating']}")
            else:
                self.log_test("DUPR in team member data", False, f"DUPR not found in team data: {alice_member}")
        else:
            self.log_test("DUPR in team member data", False, f"Failed to get team data: {response.status_code}")

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting NEW Features Backend API Tests")
        print(f"Testing against: {BASE_URL}")
        
        try:
            # Test DUPR Rating functionality
            self.test_dupr_rating_registration()
            self.test_dupr_profile_update()
            
            # Test DM system
            self.test_dm_system_setup()
            self.test_dm_chat_functionality()
            self.test_dm_conversation_list()
            self.test_team_users_for_dm()
            
            # Test Practice Attendee Chat
            self.test_practice_attendee_chat_setup()
            self.test_practice_attendee_chat()
            
            # Test DUPR in team data
            self.test_dupr_in_team_data()
            
        except Exception as e:
            print(f"❌ CRITICAL ERROR: {str(e)}")
            self.log_test("Test execution", False, f"Critical error: {str(e)}")
        
        # Print summary
        self.print_summary()
        
    def print_summary(self):
        """Print test summary"""
        print("\n" + "="*60)
        print("🎯 NEW FEATURES TEST SUMMARY")
        print("="*60)
        
        passed = sum(1 for result in self.test_results if result["success"])
        total = len(self.test_results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {total - passed}")
        print(f"Success Rate: {(passed/total*100):.1f}%" if total > 0 else "0%")
        
        if total - passed > 0:
            print("\n❌ FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  • {result['test']}: {result['details']}")
        
        print("\n" + "="*60)
        
        # Return success status
        return passed == total

if __name__ == "__main__":
    runner = TestRunner()
    success = runner.run_all_tests()
    sys.exit(0 if success else 1)