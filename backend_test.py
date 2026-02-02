#!/usr/bin/env python3

import asyncio
import httpx
import json
from datetime import datetime, timezone
import sys

# Backend URL from frontend .env
BASE_URL = "https://grudgesports.preview.emergentagent.com/api"

class DeleteAccountTester:
    def __init__(self):
        self.client = httpx.AsyncClient(timeout=30.0)
        self.test_results = []
        
    async def log_result(self, test_name: str, success: bool, message: str):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        result = f"{status}: {test_name} - {message}"
        print(result)
        self.test_results.append({
            "test": test_name,
            "success": success,
            "message": message
        })
        
    async def register_user(self, email: str, password: str, name: str, dupr_rating: float = 4.5):
        """Register a new user"""
        try:
            response = await self.client.post(f"{BASE_URL}/auth/register", json={
                "email": email,
                "password": password,
                "name": name,
                "dupr_rating": dupr_rating
            })
            
            if response.status_code == 200:
                data = response.json()
                await self.log_result("User Registration", True, f"User {name} registered successfully")
                return data["session_token"], data["user_id"]
            else:
                await self.log_result("User Registration", False, f"Failed with status {response.status_code}: {response.text}")
                return None, None
                
        except Exception as e:
            await self.log_result("User Registration", False, f"Exception: {str(e)}")
            return None, None
    
    async def create_team(self, token: str, team_name: str):
        """Create a team"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            response = await self.client.post(f"{BASE_URL}/teams", 
                json={"name": team_name}, 
                headers=headers
            )
            
            if response.status_code == 200:
                data = response.json()
                await self.log_result("Team Creation", True, f"Team '{team_name}' created successfully")
                return data["team_id"], data["invite_code"]
            else:
                await self.log_result("Team Creation", False, f"Failed with status {response.status_code}: {response.text}")
                return None, None
                
        except Exception as e:
            await self.log_result("Team Creation", False, f"Exception: {str(e)}")
            return None, None
    
    async def create_league(self, token: str, league_name: str, team_id: str):
        """Create a league"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            response = await self.client.post(f"{BASE_URL}/leagues", 
                json={"name": league_name, "team_id": team_id}, 
                headers=headers
            )
            
            if response.status_code == 200:
                data = response.json()
                await self.log_result("League Creation", True, f"League '{league_name}' created successfully")
                return data["league_id"], data["invite_code"]
            else:
                await self.log_result("League Creation", False, f"Failed with status {response.status_code}: {response.text}")
                return None, None
                
        except Exception as e:
            await self.log_result("League Creation", False, f"Exception: {str(e)}")
            return None, None
    
    async def create_practice(self, token: str, team_id: str):
        """Create a practice"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            practice_data = {
                "date": "2025-02-15",
                "time": "18:00",
                "location": "Central Courts",
                "location_name": "Downtown Sports Complex",
                "location_address": "123 Main St, City, State",
                "max_participants": 8
            }
            
            response = await self.client.post(f"{BASE_URL}/teams/{team_id}/practices", 
                json=practice_data, 
                headers=headers
            )
            
            if response.status_code == 200:
                data = response.json()
                await self.log_result("Practice Creation", True, f"Practice created successfully")
                return data["practice_id"]
            else:
                await self.log_result("Practice Creation", False, f"Failed with status {response.status_code}: {response.text}")
                return None
                
        except Exception as e:
            await self.log_result("Practice Creation", False, f"Exception: {str(e)}")
            return None
    
    async def create_season_and_match(self, token: str, league_id: str):
        """Create a season and get a match for availability testing"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            
            # Create season
            season_data = {
                "name": "Delete Test Season 2025",
                "scoring_type": "set_based",
                "rounds_robin": 1,
                "doubles_per_match": 2,
                "singles_per_match": 1,
                "points_to_win": 11,
                "sets_to_win": 2
            }
            
            response = await self.client.post(f"{BASE_URL}/leagues/{league_id}/seasons", 
                json=season_data, 
                headers=headers
            )
            
            if response.status_code == 200:
                season_data = response.json()
                await self.log_result("Season Creation", True, f"Season created successfully")
                
                # Get matches from the season
                if season_data.get("matches"):
                    match_id = season_data["matches"][0]
                    await self.log_result("Match Generation", True, f"Match generated: {match_id}")
                    return season_data["season_id"], match_id
                else:
                    await self.log_result("Match Generation", False, "No matches generated in season")
                    return season_data["season_id"], None
            else:
                await self.log_result("Season Creation", False, f"Failed with status {response.status_code}: {response.text}")
                return None, None
                
        except Exception as e:
            await self.log_result("Season Creation", False, f"Exception: {str(e)}")
            return None, None
    
    async def set_match_availability(self, token: str, match_id: str):
        """Set match availability"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            
            response = await self.client.post(f"{BASE_URL}/matches/{match_id}/availability", 
                json={"status": "available"}, 
                headers=headers
            )
            
            if response.status_code == 200:
                await self.log_result("Match Availability", True, f"Availability set successfully")
                return True
            else:
                await self.log_result("Match Availability", False, f"Failed with status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            await self.log_result("Match Availability", False, f"Exception: {str(e)}")
            return False
    
    async def rsvp_practice(self, token: str, practice_id: str):
        """RSVP to practice"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            
            response = await self.client.post(f"{BASE_URL}/practices/{practice_id}/rsvp", 
                json={"status": "going"}, 
                headers=headers
            )
            
            if response.status_code == 200:
                await self.log_result("Practice RSVP", True, f"RSVP set successfully")
                return True
            else:
                await self.log_result("Practice RSVP", False, f"Failed with status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            await self.log_result("Practice RSVP", False, f"Exception: {str(e)}")
            return False
    
    async def delete_account(self, token: str):
        """Delete the user account"""
        try:
            headers = {"Authorization": f"Bearer {token}"}
            
            response = await self.client.delete(f"{BASE_URL}/auth/account", headers=headers)
            
            if response.status_code == 200:
                await self.log_result("Account Deletion", True, f"Account deleted successfully")
                return True
            else:
                await self.log_result("Account Deletion", False, f"Failed with status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            await self.log_result("Account Deletion", False, f"Exception: {str(e)}")
            return False
    
    async def verify_user_removed_from_team(self, admin_token: str, team_id: str, deleted_user_id: str):
        """Verify user is removed from team members"""
        try:
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = await self.client.get(f"{BASE_URL}/teams/{team_id}", headers=headers)
            
            if response.status_code == 200:
                team_data = response.json()
                members = team_data.get("members", [])
                
                # Check if deleted user is still in members
                user_still_exists = any(m["user_id"] == deleted_user_id for m in members)
                
                if not user_still_exists:
                    await self.log_result("Team Member Removal Verification", True, f"User successfully removed from team members")
                    return True
                else:
                    await self.log_result("Team Member Removal Verification", False, f"User still exists in team members")
                    return False
            else:
                await self.log_result("Team Member Removal Verification", False, f"Failed to get team data: {response.status_code}")
                return False
                
        except Exception as e:
            await self.log_result("Team Member Removal Verification", False, f"Exception: {str(e)}")
            return False
    
    async def verify_user_removed_from_practice(self, admin_token: str, team_id: str, deleted_user_id: str):
        """Verify user is removed from practice attendees"""
        try:
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = await self.client.get(f"{BASE_URL}/teams/{team_id}/practices", headers=headers)
            
            if response.status_code == 200:
                practices = response.json()
                
                # Check all practices for the deleted user
                user_found_in_practices = False
                for practice in practices:
                    attendees = practice.get("attendees", [])
                    if any(a["user_id"] == deleted_user_id for a in attendees):
                        user_found_in_practices = True
                        break
                
                if not user_found_in_practices:
                    await self.log_result("Practice Attendee Removal Verification", True, f"User successfully removed from practice attendees")
                    return True
                else:
                    await self.log_result("Practice Attendee Removal Verification", False, f"User still exists in practice attendees")
                    return False
            else:
                await self.log_result("Practice Attendee Removal Verification", False, f"Failed to get practices: {response.status_code}")
                return False
                
        except Exception as e:
            await self.log_result("Practice Attendee Removal Verification", False, f"Exception: {str(e)}")
            return False
    
    async def verify_user_removed_from_matches(self, admin_token: str, match_id: str, deleted_user_id: str):
        """Verify user is removed from match availability and assignments"""
        try:
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = await self.client.get(f"{BASE_URL}/matches/{match_id}", headers=headers)
            
            if response.status_code == 200:
                match_data = response.json()
                
                # Check home and away availability
                home_availability = match_data.get("home_availability", [])
                away_availability = match_data.get("away_availability", [])
                
                # Check home and away assignments
                home_assignments = match_data.get("home_assignments", [])
                away_assignments = match_data.get("away_assignments", [])
                
                # Check if deleted user is still in any of these lists
                user_in_home_availability = any(a["user_id"] == deleted_user_id for a in home_availability)
                user_in_away_availability = any(a["user_id"] == deleted_user_id for a in away_availability)
                user_in_home_assignments = any(a["user_id"] == deleted_user_id for a in home_assignments)
                user_in_away_assignments = any(a["user_id"] == deleted_user_id for a in away_assignments)
                
                user_still_in_match = (user_in_home_availability or user_in_away_availability or 
                                     user_in_home_assignments or user_in_away_assignments)
                
                if not user_still_in_match:
                    await self.log_result("Match Availability/Assignment Removal Verification", True, f"User successfully removed from match availability and assignments")
                    return True
                else:
                    await self.log_result("Match Availability/Assignment Removal Verification", False, f"User still exists in match data")
                    return False
            else:
                await self.log_result("Match Availability/Assignment Removal Verification", False, f"Failed to get match data: {response.status_code}")
                return False
                
        except Exception as e:
            await self.log_result("Match Availability/Assignment Removal Verification", False, f"Exception: {str(e)}")
            return False
    
    async def verify_user_account_deleted(self, deleted_user_token: str):
        """Verify user account no longer exists by trying to access profile"""
        try:
            headers = {"Authorization": f"Bearer {deleted_user_token}"}
            
            response = await self.client.get(f"{BASE_URL}/auth/me", headers=headers)
            
            if response.status_code == 401:
                await self.log_result("User Account Deletion Verification", True, f"User account successfully deleted (401 Unauthorized)")
                return True
            else:
                await self.log_result("User Account Deletion Verification", False, f"User account still accessible: {response.status_code}")
                return False
                
        except Exception as e:
            await self.log_result("User Account Deletion Verification", False, f"Exception: {str(e)}")
            return False
    
    async def verify_notifications_deleted(self, admin_token: str, deleted_user_id: str):
        """Verify user's notifications are deleted by checking if admin can still see join request notifications"""
        try:
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = await self.client.get(f"{BASE_URL}/notifications", headers=headers)
            
            if response.status_code == 200:
                notifications = response.json()
                
                # Look for any notifications related to the deleted user
                user_related_notifications = [
                    n for n in notifications 
                    if (n.get("data", {}).get("user_id") == deleted_user_id or 
                        deleted_user_id in str(n.get("body", "")))
                ]
                
                if not user_related_notifications:
                    await self.log_result("Notification Cleanup Verification", True, f"No notifications found related to deleted user")
                    return True
                else:
                    await self.log_result("Notification Cleanup Verification", False, f"Found {len(user_related_notifications)} notifications still related to deleted user")
                    return False
            else:
                await self.log_result("Notification Cleanup Verification", False, f"Failed to get notifications: {response.status_code}")
                return False
                
        except Exception as e:
            await self.log_result("Notification Cleanup Verification", False, f"Exception: {str(e)}")
            return False
    
    async def run_complete_delete_account_test(self):
        """Run the complete E2E delete account test"""
        print("🎯 STARTING COMPLETE E2E DELETE ACCOUNT TEST")
        print("=" * 60)
        
        # Step 1: Register user to be deleted
        timestamp = datetime.now().strftime("%H%M%S")
        user_email = f"user_to_delete_{timestamp}@test.com"
        user_token, user_id = await self.register_user(user_email, "password123", f"User ToDelete {timestamp}", 4.5)
        
        if not user_token:
            print("❌ CRITICAL: Cannot proceed without user registration")
            return False
        
        # Step 2: Create a team
        team_id, team_invite_code = await self.create_team(user_token, f"Delete Test Team {timestamp}")
        
        if not team_id:
            print("❌ CRITICAL: Cannot proceed without team creation")
            return False
        
        # Step 3: Create and join a league
        league_id, league_invite_code = await self.create_league(user_token, f"Delete Test League {timestamp}", team_id)
        
        if not league_id:
            print("❌ CRITICAL: Cannot proceed without league creation")
            return False
        
        # Step 4: Create a practice
        practice_id = await self.create_practice(user_token, team_id)
        
        if not practice_id:
            print("⚠️ WARNING: Practice creation failed, continuing test")
        
        # Step 5: Create a second user and team for league (needed for season creation)
        admin_email = f"admin_user_{timestamp}@test.com"
        admin_token, admin_id = await self.register_user(admin_email, "password123", f"Admin User {timestamp}", 5.0)
        
        admin_team_id = None
        if admin_token:
            admin_team_id, admin_team_invite = await self.create_team(admin_token, f"Admin Team {timestamp}")
            
            if admin_team_id:
                # Join admin team to league
                join_league_response = await self.client.post(f"{BASE_URL}/leagues/join-request", 
                    json={"invite_code": league_invite_code, "team_id": admin_team_id}, 
                    headers={"Authorization": f"Bearer {admin_token}"}
                )
                
                if join_league_response.status_code == 200:
                    # Approve the league join request
                    league_requests_response = await self.client.get(f"{BASE_URL}/leagues/{league_id}/join-requests", 
                        headers={"Authorization": f"Bearer {user_token}"}
                    )
                    
                    if league_requests_response.status_code == 200:
                        league_requests = league_requests_response.json()
                        if league_requests:
                            league_request_id = league_requests[0]["request_id"]
                            await self.client.post(f"{BASE_URL}/leagues/{league_id}/join-requests/{league_request_id}/respond", 
                                json={"action": "approve"}, 
                                headers={"Authorization": f"Bearer {user_token}"}
                            )
                            await self.log_result("Admin Team League Join", True, "Admin team added to league for season creation")
        
        # Step 6: Create season and set match availability (now with 2 teams)
        season_id, match_id = await self.create_season_and_match(user_token, league_id)
        
        if match_id:
            await self.set_match_availability(user_token, match_id)
        else:
            print("⚠️ WARNING: No match available for availability testing")
        
        # Step 7: RSVP to practice if it was created
        if practice_id:
            await self.rsvp_practice(user_token, practice_id)
        
        # Step 8: Add admin to original team for verification purposes
        if admin_token:
            # Add admin to team by having them join
            join_response = await self.client.post(f"{BASE_URL}/teams/join-request", 
                json={"invite_code": team_invite_code}, 
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            if join_response.status_code == 200:
                # Approve the join request
                requests_response = await self.client.get(f"{BASE_URL}/teams/{team_id}/join-requests", 
                    headers={"Authorization": f"Bearer {user_token}"}
                )
                
                if requests_response.status_code == 200:
                    requests = requests_response.json()
                    if requests:
                        request_id = requests[0]["request_id"]
                        await self.client.post(f"{BASE_URL}/teams/{team_id}/join-requests/{request_id}/respond", 
                            json={"action": "approve"}, 
                            headers={"Authorization": f"Bearer {user_token}"}
                        )
                        await self.log_result("Admin User Team Join", True, "Admin user added to team for verification")
        
        print("\n🗑️ EXECUTING ACCOUNT DELETION")
        print("-" * 40)
        
        # Step 8: Delete the account
        deletion_success = await self.delete_account(user_token)
        
        if not deletion_success:
            print("❌ CRITICAL: Account deletion failed")
            return False
        
        print("\n🔍 VERIFYING COMPLETE DATA CLEANUP")
        print("-" * 40)
        
        # Step 9: Verify complete removal
        verification_results = []
        
        # Verify user account is deleted
        verification_results.append(await self.verify_user_account_deleted(user_token))
        
        # Verify user removed from team (if admin user exists)
        if admin_token:
            verification_results.append(await self.verify_user_removed_from_team(admin_token, team_id, user_id))
            
            # Verify user removed from practices
            if practice_id:
                verification_results.append(await self.verify_user_removed_from_practice(admin_token, team_id, user_id))
            
            # Verify user removed from matches
            if match_id:
                verification_results.append(await self.verify_user_removed_from_matches(admin_token, match_id, user_id))
            
            # Verify notifications cleanup
            verification_results.append(await self.verify_notifications_deleted(admin_token, user_id))
        
        # Summary
        print("\n📊 TEST SUMMARY")
        print("=" * 60)
        
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r["success"])
        failed_tests = total_tests - passed_tests
        
        print(f"Total Tests: {total_tests}")
        print(f"Passed: {passed_tests}")
        print(f"Failed: {failed_tests}")
        print(f"Success Rate: {(passed_tests/total_tests)*100:.1f}%")
        
        if failed_tests > 0:
            print("\n❌ FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  - {result['test']}: {result['message']}")
        
        overall_success = all(verification_results) and deletion_success
        
        if overall_success:
            print("\n🎉 DELETE ACCOUNT E2E TEST COMPLETED SUCCESSFULLY!")
            print("✅ User account and all associated data completely removed")
        else:
            print("\n❌ DELETE ACCOUNT E2E TEST FAILED!")
            print("⚠️ Some data may not have been properly cleaned up")
        
        return overall_success
    
    async def cleanup(self):
        """Cleanup resources"""
        await self.client.aclose()

async def main():
    """Main test execution"""
    tester = DeleteAccountTester()
    
    try:
        success = await tester.run_complete_delete_account_test()
        return 0 if success else 1
    except Exception as e:
        print(f"❌ CRITICAL ERROR: {str(e)}")
        return 1
    finally:
        await tester.cleanup()

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)