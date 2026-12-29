import Foundation
import Capacitor
import AuthenticationServices

/**
 * Sign in with Apple, as Apple's own sheet (Face ID / Touch ID / passcode).
 *
 * authorize({ nonce }) → { identityToken, authorizationCode, user, email, name }
 *   identityToken  Apple's signed JWT; the server checks it (server: src/influencers/apple.js).
 *   authorizationCode  Apple's one-time code (five minutes); the server swaps it for the token it
 *                  revokes when the account is deleted. '' if Apple gave none.
 *   user           Apple's stable id for this person and this developer team.
 *   email, name    only on the first sign-in with this Apple ID; '' afterwards.
 * Rejects with code CANCELLED when the person closes the sheet, FAILED otherwise.
 *
 * The app target needs the "Sign in with Apple" capability (ios/App/App/App.entitlements).
 */
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise)
    ]

    // One sheet at a time: the call waiting for Apple's answer.
    private var pending: CAPPluginCall?

    @objc func authorize(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.pending != nil {
                call.reject("Apple sign-in is already open.", "BUSY")
                return
            }
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            if let nonce = call.getString("nonce"), !nonce.isEmpty {
                request.nonce = nonce
            }
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.pending = call
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return self.bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let call = self.pending
        self.pending = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken,
              let token = String(data: data, encoding: .utf8) else {
            call?.reject("Apple did not return a sign-in token. Please try again.", "FAILED")
            return
        }
        var code = ""
        if let codeData = credential.authorizationCode {
            code = String(data: codeData, encoding: .utf8) ?? ""
        }
        var name = ""
        if let fullName = credential.fullName {
            name = PersonNameComponentsFormatter().string(from: fullName)
        }
        call?.resolve([
            "identityToken": token,
            "authorizationCode": code,
            "user": credential.user,
            "email": credential.email ?? "",
            "name": name
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let call = self.pending
        self.pending = nil
        if let failure = error as? ASAuthorizationError, failure.code == .canceled {
            call?.reject("Apple sign-in was cancelled.", "CANCELLED")
            return
        }
        call?.reject("Apple sign-in could not finish. Please try again.", "FAILED", error)
    }
}
